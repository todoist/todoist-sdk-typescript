<!--
Write this for a teammate who has never worked on this part of the Todoist SDK.
Explain it the way you would if they sat next to you: plain words, short
sentences, and any project term explained the first time you use it.

The diff already shows how the code changed, so don't repeat it. In TL;DR, Why
and What changes, don't name files, internal modules, helpers or schemas.
Explain why the PR exists and what changes in behavior: what the SDK's methods,
arguments, return values and errors do for the code that calls them. Public
names callers use, such as a method, an argument or an exported type, are fine
when they help; a new method can be the point of the PR. A refactor may name the
symbol it moves or renames when that is the point of the PR.

If the description doesn't fit on one screen, cut it or link to the issue.
Omit sections that don't apply, with their headings and placeholders.
Remove all instructional HTML comments from the final PR description.
-->

<!--
Use a Conventional Commits PR title (see CONTRIBUTING.md). semantic-release reads
it to pick the version: `feat:` is a minor, `fix:` a patch, and a `!` after the
type (`feat!:`) a major.
-->

## ⚡ TL;DR

<!-- One or two sentences a reviewer can read in a few seconds. Don't repeat them in Why. -->

## 🤔 Why

<!--
What problem does this solve, or which feature is it part of? What happens today
without it? Ground it in the issue, the request or a measurement; don't invent a
problem. If a number helps, show it, and say how you measured it.
-->

## 🛠 What changes

<!--
Describe what changes in behavior, not in the code. For a change to a flow, a
before/after example or a Mermaid diagram often says more than paragraphs.

If callers must change their code, say what they change, and mark the title as
breaking. Add only if relevant, one sentence each: a trade-off, a known gap.

If the PR is part of a stack, describe only what it adds on top of the PR below it.
-->

## 🔗 Reference

<!-- GitHub issues (Closes #...), the Todoist API docs, and related PRs. -->

## 🧪 Test plan

<!--
Steps a reviewer can run to see the change, with checkboxes for what to check.
For a method, call it on a test account from a build of this branch, or check
the raw API response with `npm run api:request`. Don't list the checks CI runs.

If manual checks don't apply, replace the steps with a brief reason, e.g. "Not
applicable: this PR only changes tests; green CI is sufficient."

Example:
1. Build this branch and call the changed method from a short script.
    - [ ] It returns the new field.
    - [ ] Calls without the new argument behave as before.
-->
