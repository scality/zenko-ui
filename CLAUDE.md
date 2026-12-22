# zenko-ui

This is the **Zenko UI**, a React-based web frontend for the Scality Zenko multi-cloud data management platform. It provides:

- Multi-cloud data browser and management interface (`src/react/databrowser/`)
- Account and IAM management (`src/react/account/`)
- Storage location configuration (`src/react/locations/`)
- Endpoint management (`src/react/endpoint/`)
- OIDC-based authentication with React Router v7

## Tech Stack

- **React 18** with TypeScript
- **Styled Components** for styling
- **React Query** for data fetching
- **React Router v7** for routing
- **React Hook Form** + Joi for form validation
- **Rspack** (with Module Federation) for bundling
- **Biome** for linting/formatting
- **Jest** + React Testing Library for tests
- **Scality internal deps**: `@scality/core-ui`, `@scality/module-federation`, `@scality/data-browser-library`, `zenkoclient`

## Branch naming

Always prefix branches (and PRs) with `bugfix/` instead of `fix/` — some of our tooling
only picks up the PR when the branch uses that prefix.

## Modals and forms (core-ui usage telemetry)

core-ui reports anonymous `ui.modal_action` and `ui.form_submit` events from the Modal's
confirm action and the Form's submit, so:

- Pass core-ui `Modal` buttons through `actions` (`confirm`, `cancel`, `extra`), never `footer`.
- Action labels are constant text written in code ("Delete", "Confirm"): never interpolate a
  resource name, count or user input; put those in the modal body.
- When the confirm action's `onClick` (`actions.confirm`) or a core-ui `Form`'s `onSubmit`
  calls the server, return the call's promise (`return mutateAsync(...)`, not `mutate(...)`;
  with react-hook-form, from the function given to `handleSubmit`). Keep `onSuccess`/`onError`
  for the UI, and don't catch the error there: core-ui absorbs the rejection. Only those two
  absorb it: a `cancel`/`extra` handler, an inline button, a raw `<form onSubmit>` or an effect
  that reaches the same handler must catch the rejection itself.
- Show progress with `isLoading` on the action, not a "Deleting..."-style label.
