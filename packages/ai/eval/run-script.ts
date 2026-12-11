/** A mistake in how a script of the evaluation was run, which its message tells plainly. */
export class ScriptUsageError extends Error {}

/**
 * Runs the main function of a script: a mistake of use is told without a stack and fails the
 * script; any other error goes through as it is.
 */
export async function runScript(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    if (!(error instanceof ScriptUsageError)) throw error;
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
