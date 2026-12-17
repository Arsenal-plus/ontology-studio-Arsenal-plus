declare module "rdf-canonize" {
  export function canonize(
    input: string,
    options: Record<string, unknown>,
  ): Promise<string>;
}
