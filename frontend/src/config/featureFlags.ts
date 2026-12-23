export const ENABLE_MODEL_VALIDATION_GATE: boolean =
  String(import.meta.env.VITE_ENABLE_MODEL_VALIDATION_GATE ?? 'false').toLowerCase() === 'true';

// Set to true when real experimental data is used
export const SHOW_WARNINGS: boolean =
  String(import.meta.env.VITE_SHOW_WARNINGS ?? 'false').toLowerCase() === 'true';
