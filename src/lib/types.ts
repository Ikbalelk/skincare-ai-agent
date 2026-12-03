export type SkinType = "dry" | "oily" | "combination" | "normal" | "sensitive";
export type HairType = "straight" | "wavy" | "curly" | "coily";
export type Period = "am" | "pm" | "weekly";

export type Active =
  | "retinoid"
  | "aha"
  | "bha"
  | "pha"
  | "vitamin_c"
  | "niacinamide"
  | "benzoyl_peroxide"
  | "azelaic_acid"
  | "spf"
  | "hydrator"
  | "barrier";

export interface Profile {
  userId: string;
  skinType: SkinType | null;
  hairType: HairType | null;
  concerns: string[];
  allergies: string[];
  goals: string | null;
  pregnant: boolean;
  updatedAt?: string;
}

export interface RoutineStep {
  id: number;
  period: Period;
  position: number;
  product: string;
  category: string;
  ingredients: string | null;
  actives: Active[];
}

export interface HistoryEntry {
  id: number;
  product: string;
  verdict: "liked" | "neutral" | "disliked" | "reaction" | "analyzed";
  reaction: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Repo {
  getProfile(userId: string): Promise<Profile>;
  updateProfile(userId: string, patch: Partial<Omit<Profile, "userId">>): Promise<Profile>;
  listRoutine(userId: string): Promise<RoutineStep[]>;
  addRoutineStep(userId: string, step: Omit<RoutineStep, "id" | "position"> & { position?: number }): Promise<RoutineStep>;
  removeRoutineStep(userId: string, id: number): Promise<boolean>;
  addHistory(userId: string, entry: Omit<HistoryEntry, "id" | "createdAt">): Promise<HistoryEntry>;
  listHistory(userId: string, limit?: number): Promise<HistoryEntry[]>;
}

export function emptyProfile(userId: string): Profile {
  return { userId, skinType: null, hairType: null, concerns: [], allergies: [], goals: null, pregnant: false };
}
