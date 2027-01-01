# Third-party inventory

| Component | Treatment |
| --- | --- |
| [nsDeploy](https://github.com/cognizant-ai-lab/nsdeploy) browser code, including generated kernel modules | Retain public/runtime/LICENSE.txt, the Apache 2.0 text. The adapted engine, kernel, runner, remote, MCP and inference files carry modification notices. public/runtime/public.js is local code. The optional external runner is unused. |
| [Golden Basic](https://github.com/cognizant-ai-lab/nsdeploy/tree/58e5f31f1ab279c918cc091f394a479c7703526c/tests/bundle/golden/static_basic/golden_basic) | Live read of published JSON for interoperability. No peer scripts are loaded. |
| Bricolage Grotesque and Public Sans | Retain both SIL Open Font License files in public/fonts. |
| Marketplace demo images | See [PHOTOS.md](PHOTOS.md) for 23 Unsplash photographs and 27 AI-generated illustrations, including the demo portfolio images. Neither set is offered under the code license. |
| US government area data | [Geographic sources and rebuild](GEOGRAPHY.md). |
| [Supabase JavaScript client](https://github.com/supabase/supabase-js) | Imported by the Edge Function from npm at version 2.89.0. No service secrets or vendored server package are in the archive. |
| [Vercel Blob SDK](https://github.com/vercel/storage/tree/main/packages/blob) | Apache 2.0. Version 3.0.1 installed from npm for the production backup function. The archive includes the dependency manifest. |
| Hosted products | Supabase, Vercel, model providers and external login providers have their own service terms. |

## Scope of the grant

Copyright 2026 Kristin Dahl for original contributions. [Apache 2.0](LICENSE) covers original software in both apps, including browser and server code, network definitions, tests and build scripts. See [NOTICE](NOTICE). Keep applicable third-party notices with redistributed copies.

The software grant does not cover photography, illustrations, brand artwork (including the robot, duck, logos and wordmarks), video, screenshots or member content. It conveys no rights to the names BarterBot or Little Again as branding. Preserve each font's own license. Check the separate image and data terms before distributing your own instance. Use your own branding and media for a new marketplace.
