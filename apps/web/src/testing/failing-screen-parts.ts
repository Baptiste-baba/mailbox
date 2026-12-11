/** Fails to render, as a part of the screen that breaks. */
function failToRender(): never {
  throw new Error('Failed to render, as the test wants');
}

// Named as the parts they stand in for, so that a mocked module of the app can be this one.
export const MailList = failToRender;
export const MailboxSettings = failToRender;
export const ComposeMessage = failToRender;
