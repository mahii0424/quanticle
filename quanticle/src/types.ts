export interface NotebookCell {
  cell_type: "code" | "markdown";
  source: string[];
}

export interface JupyterNotebook {
  cells: NotebookCell[];
  metadata: any;
  nbformat: number;
  nbformat_minor: number;
}
