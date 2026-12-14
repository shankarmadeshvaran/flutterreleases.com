export {};

declare global {
  interface Window {
    minilytics?: ((
      command: 'goal' | 'identify' | 'pageview',
      value?: string | { user_id?: string; email?: string; name?: string },
      properties?: Record<string, unknown>,
    ) => void) & {
      attribution?: () => { ml_visitor_id?: string; ml_session_id?: string };
    };
  }
}
