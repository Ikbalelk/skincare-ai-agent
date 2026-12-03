# ✨ Glow – Agent IA skincare & haircare

Agent conversationnel qui **lit les étiquettes d'ingrédients (INCI) en photo**, les analyse selon **ton profil**, et gère ta **routine** et ton **historique produits** grâce au *tool calling* de Claude.

![Next.js](https://img.shields.io/badge/Next.js-15-black) ![Claude](https://img.shields.io/badge/LLM-Claude%20API-c2577a) ![PostgreSQL](https://img.shields.io/badge/DB-PostgreSQL-336791) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-black) ![License](https://img.shields.io/badge/license-MIT-lightgrey)

> 🔗 **Démo** : `https://<ton-projet>.vercel.app`

## Fonctionnalités

- 📷 **Vision** : photo d'une étiquette → transcription de la liste INCI par Claude
- 🔍 **Analyse INCI déterministe** : base de référence d'environ 90 ingrédients (actifs, filtres UV, huiles comédogènes, allergènes de parfum déclarés dans l'UE, sulfates, silicones, alcools asséchants…). Les alertes viennent de cette base, pas de la mémoire du modèle.
- 👤 **Profil persistant** : type de peau et de cheveux, préoccupations, allergies, objectifs, grossesse. L'agent le met à jour seul au fil de la conversation.
- 🧴 **Routine** matin / soir / hebdo : ordre d'application conseillé et **détection des conflits d'actifs** (rétinoïde + AHA/BHA, peroxyde de benzoyle, sur-exfoliation, actifs photosensibilisants sans SPF…)
- 📝 **Historique** : produits analysés, ressentis et réactions, réutilisés lors des analyses suivantes
- 🔒 Session anonyme par cookie httpOnly : pas d'inscription

## Architecture

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant UI as Next.js (client)
    participant API as /api/chat
    participant C as Claude (vision + tools)
    participant T as Outils
    participant DB as PostgreSQL

    U->>UI: photo d'étiquette + question
    UI->>API: messages + image (redimensionnée)
    API->>DB: lecture du profil
    API->>C: system prompt (profil) + messages + 8 outils
    C-->>API: tool_use analyze_ingredients(inci)
    API->>T: analyse INCI × profil
    T->>DB: historique
    T-->>API: actifs, alertes, réactions passées
    API->>C: tool_result
    C-->>API: réponse finale
    API-->>UI: réponse + outils appelés + profil + routine
```

### Outils exposés à l'agent

| Outil | Rôle |
|---|---|
| `get_profile` / `update_profile` | Lire et mettre à jour le profil persistant |
| `analyze_ingredients` | Analyser une liste INCI selon le profil, puis l'enregistrer dans l'historique |
| `get_routine` | Routine triée et alertes de compatibilité |
| `add_routine_step` / `remove_routine_step` | Gérer la routine. Les actifs sont déduits de l'INCI. |
| `log_product_feedback` / `get_history` | Ressentis et réactions sur les produits |

La boucle agent (`src/lib/agent.ts`) exécute les appels d'outils, renvoie les résultats à Claude et s'arrête après 8 tours au maximum. Les erreurs d'outil sont renvoyées au modèle (`is_error`) au lieu de faire planter la requête.

## Démarrage

```bash
git clone https://github.com/<ton-user>/skincare-ai-agent.git
cd skincare-ai-agent
npm install
cp .env.example .env.local   # renseigner ANTHROPIC_API_KEY (et DATABASE_URL)
npm run db:migrate           # crée les tables (si DATABASE_URL est défini)
npm run dev                  # http://localhost:3000
```

Sans `DATABASE_URL`, l'application utilise un stockage en mémoire, pratique pour essayer en local.

## Déploiement sur Vercel

1. Importer le dépôt sur [vercel.com/new](https://vercel.com/new).
2. Ajouter une base Postgres depuis l'onglet **Storage** (Neon). `DATABASE_URL` est alors injectée automatiquement.
3. Ajouter `ANTHROPIC_API_KEY` dans *Settings → Environment Variables*.
4. Appliquer le schéma une fois : `DATABASE_URL=... npm run db:migrate`.
5. Déployer.

## Tests

```bash
npm test         # node --test (Node ≥ 22.18, TypeScript exécuté nativement)
npm run typecheck
```

Les tests couvrent :
- le parsing INCI (parenthèses, `Aqua/Water/Eau`, sections « may contain »)
- les alertes personnalisées (grossesse, allergies, peau acnéique ou sensible, cheveux bouclés)
- les conflits de routine
- **la boucle agent avec un faux client Claude** : exécution des outils, renvoi des `tool_result`, persistance du profil, limite de tours

## Structure

```
src/
├── app/
│   ├── api/chat/route.ts    # boucle agent
│   ├── api/state/route.ts   # profil, routine, historique pour le panneau latéral
│   └── page.tsx, layout.tsx, globals.css
├── components/Glow.tsx      # chat, upload photo, panneau profil/routine
└── lib/
    ├── agent.ts             # system prompt + boucle tool calling
    ├── anthropic.ts         # client Messages API (fetch)
    ├── tools.ts             # définitions et exécution des outils
    ├── inci.ts              # base INCI + analyse
    ├── routine.ts           # conflits d'actifs, ordre d'application
    ├── db.ts                # repository PostgreSQL
    └── memory-repo.ts       # repository en mémoire (tests, dev)
db/schema.sql
tests/
```

## Limites

Glow donne des conseils cosmétiques généraux et ne remplace pas un dermatologue. Les indices de comédogénicité sont indicatifs, et un ingrédient absent de la base est signalé comme « non évalué ».

## Licence

MIT
