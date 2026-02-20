declare module "reactjs-localstorage" {
  export const reactLocalStorage: {
    set(key: string, value: string | number | boolean): string;
    get(key: string, defaultValue?: string, silent?: boolean): string;
    setObject(key: string, value: object): string;
    getObject(key: string, defaultValue?: object, silent?: boolean): object;
    remove(key: string): void;
    clear(): void;
  };
}
