# Amal branch policy

- `main` is excluded from the count.
- At most two non-main remote branches are allowed.
- Do not create a new branch until an existing branch has been merged or otherwise resolved.
- Existing branch updates and merges are allowed; this policy never deletes or rewrites branches.

## Enable the local push guard

Run once in each clone:

```bash
chmod +x .githooks/pre-push
git config core.hooksPath "$(git rev-parse --show-toplevel)/.githooks"
```

The committed `.githooks/pre-push` hook checks the remote branch count before pushing a newly-created branch. Existing branch updates are not blocked.

## GitHub-side detection and limitation

The GitHub Actions workflow checks the count when GitHub reports a branch creation and can flag a violation. GitHub Actions runs after the branch has been created, so it is detection, not a server-side veto. A true server-side creation veto based on a dynamic repository-wide count requires a GitHub App or external service with repository administration permissions; a normal workflow or branch-protection rule cannot atomically enforce this count.

The current repository already has more than two non-main branches. This policy prevents additional branch creation through configured local hooks and reports the existing over-limit state; it does not delete or alter existing branches.
