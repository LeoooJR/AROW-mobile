export default abstract class Step {
  /** Fix a workflow step's identity so the progress heading can render it consistently. */
  protected constructor(
    public readonly number: number,
    public readonly title: string,
  ) {}

  /** Describe the next requirement or completed selection for this step. */
  public abstract get status(): string;
}
