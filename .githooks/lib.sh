# Shared by the hooks in this directory; sourced, not run. `pnpm prepare` (which `pnpm install` runs) points git here
# with `git config core.hooksPath .githooks`. See "Git Hooks" in CONTRIBUTING.md.

# A GUI client can run hooks with a PATH that lacks pnpm. Skipping with a note beats blocking every commit from it; CI
# runs the same checks either way.
require_pnpm() {
  if ! command -v pnpm >/dev/null 2>&1; then
    echo "[$1] pnpm is not on PATH here, so this check was skipped. CI still runs it." >&2
    exit 0
  fi
}

# Warns when the running Node's major differs from .nvmrc. Nothing in pnpm enforces `engines` by default, and a
# different major passes `pnpm check` while describing a runtime the deployment doesn't have.
warn_node_mismatch() {
  wanted=$(tr -d 'v \n' < .nvmrc | cut -d. -f1)
  actual=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo "none")
  if [ "$wanted" != "$actual" ]; then
    echo "[$1] Node $actual is running, but .nvmrc names Node $wanted. Run \`nvm use\` (or your manager's equivalent)." >&2
  fi
}
