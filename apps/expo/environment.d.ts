declare namespace NodeJS {
  interface ProcessEnv {
    readonly EXPO_PUBLIC_API_URL?: string;
    readonly EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
    readonly EXPO_PUBLIC_SUPABASE_URL?: string;
  }
}

declare module "*.webp" {
  const source: number;
  export default source;
}

declare module "*.ttf" {
  const source: number;
  export default source;
}

declare module "*.png" {
  const source: number;
  export default source;
}
