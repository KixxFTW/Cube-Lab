export interface CurriculumItem {
  name: string;
  detail?: string;
}

export interface CurriculumTopic {
  title: string;
  items: CurriculumItem[];
}

export interface CurriculumSection {
  title: string;
  topics: CurriculumTopic[];
}

export const CURRICULUM: CurriculumSection[] = [
  {
    title: "Beginner & Intermediate",
    topics: [
      {
        title: "Triggers",
        items: [
          { name: "Sexy Move (Righty)", detail: "R U R' U'" },
          { name: "Lefty Trigger", detail: "L' U' L U" },
          { name: "Sledgehammer" },
          { name: "Hedgeslammer" },
        ],
      },
      {
        title: "Layer-by-Layer (LBL)",
        items: [{ name: "LBL method" }],
      },
      {
        title: "4-Look Last Layer (4LLL)",
        items: [
          { name: "2-Look OLL" },
          { name: "2-Look PLL" },
        ],
      },
    ],
  },
  {
    title: "Core Speedcubing (CFOP)",
    topics: [
      {
        title: "F2L (First Two Layers)",
        items: [
          { name: "F2L" },
          { name: "Advanced F2L" },
        ],
      },
      {
        title: "OLL — Orient Last Layer",
        items: [
          { name: "Full OLL" },
          { name: "OCLL" },
          { name: "Dot Cases" },
          { name: "T-Shapes" },
          { name: "Squares" },
          { name: "C-Shapes" },
          { name: "W-Shapes" },
          { name: "P-Shapes" },
          { name: "I-Shapes" },
          { name: "Fish Shapes" },
          { name: "Knight Move Shapes" },
          { name: "Awkward Shapes" },
          { name: "Lightning Bolts" },
          { name: "Small L-Shapes" },
        ],
      },
      {
        title: "PLL — Permute Last Layer",
        items: [
          { name: "Ua" }, { name: "Ub" }, { name: "H" }, { name: "Z" },
          { name: "Aa" }, { name: "Ab" }, { name: "E" }, { name: "T" },
          { name: "F" }, { name: "Ja" }, { name: "Jb" }, { name: "Ra" },
          { name: "Rb" }, { name: "Y" }, { name: "V" }, { name: "Na" },
          { name: "Nb" }, { name: "Ga" }, { name: "Gb" }, { name: "Gc" },
          { name: "Gd" },
        ],
      },
    ],
  },
];
