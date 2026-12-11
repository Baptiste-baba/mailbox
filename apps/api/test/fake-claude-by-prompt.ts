import { FakeClaude } from '@mailbox/ai/testing';

/**
 * Claude answered by one fake per prompt. An opening asks for the summary of the conversation and
 * for those of the messages at once, in no set order: a single queue of scripted answers would
 * meet them either way. The summary of the conversation is the only request read as a stream.
 */
export class FakeClaudeByPrompt {
  readonly conversation = new FakeClaude();
  readonly messages = new FakeClaude();

  /**
   * Answers the requests to Claude until the returned function restores the global `fetch`.
   * Before the api starts: its client keeps the `fetch` it finds when created.
   */
  install(): () => void {
    const restoreMessages = this.messages.install();
    const restoreConversation = this.conversation.install('streamed');
    return () => {
      restoreConversation();
      restoreMessages();
    };
  }

  /** Every request received, by either fake. */
  get requests() {
    return [...this.conversation.requests, ...this.messages.requests];
  }
}
