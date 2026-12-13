export class ModalStack {
  private readonly ids: string[] = [];
  private readonly listeners = new Set<() => void>();

  public register(id: string): () => void {
    if (!this.ids.includes(id)) {
      this.ids.push(id);
      this.emit();
    }
    return () => this.unregister(id);
  }

  public unregister(id: string): void {
    const index = this.ids.indexOf(id);
    if (index === -1) return;
    this.ids.splice(index, 1);
    this.emit();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public isTop(id: string): boolean {
    return this.ids.at(-1) === id;
  }

  public layer(id: string): number {
    const index = this.ids.indexOf(id);
    return 1000 + Math.max(index, 0) * 20;
  }

  public get size(): number {
    return this.ids.length;
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }
}

export const modalStack = new ModalStack();

