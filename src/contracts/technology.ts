export interface Dependency {
  name: string;
  version: string;
  dev: boolean;
}

export interface ITechnologyAdapter {
  readonly name: string;

  /** Returns true if the given directory uses this technology. */
  detect(projectRoot: string): Promise<boolean>;

  /** Reads a project manifest and returns its dependencies. */
  readDependencies(projectPath: string): Promise<Dependency[]>;

  /** Installs a package at the given version into the project. */
  install(projectRoot: string, name: string, version: string, dev: boolean): Promise<void>;
}
