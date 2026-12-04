---
"universal-plugin": patch
---

The generated CLI forwarder now runs npx with `--prefix` set to its own folder. Before this change, running a forwarder from the root of a pnpm workspace where the package is a dependency of a nested project failed with `<bin>: not found`: npx treated the nested copy as installed but could not find its bin. The CLI still runs in the user's working directory. Run `plugin build` to regenerate your forwarders.
