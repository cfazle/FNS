declare module "mochawesome-merge" {
  interface MergeOptions {
    files: string[];
  }
  function merge(options: MergeOptions): Promise<any>;
  export { merge };
}
