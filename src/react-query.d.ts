import '@tanstack/react-query';

// v5 types query and mutation errors as `Error`; v3 typed them `unknown`, and this app throws API problem
// bodies and plain objects as well as `Error` instances.
declare module '@tanstack/react-query' {
  interface Register {
    defaultError: unknown;
  }
}
