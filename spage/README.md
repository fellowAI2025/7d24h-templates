# SPage templates

`<id>/` holds `manifest.json` (`7d24h-template/v1`, `docFormat: "spage"`),
`template.spage` and `LICENSE`. "Add to my templates" in the app imports
`template.spage` as a document of the user's own.

The files are built, never edited here: the text is in
`scripts/system-templates/spage` of the 7d24h repository, and

```sh
node scripts/system-templates/build.mjs <this repository> <YYYY.M.N>
```

writes them. A new text needs a new version.

SPage 系统模板是一份打包好的文档，由 7d24h 仓库的 `scripts/system-templates/spage` 生成，
不在这里直接改。改了内容要换新的版本号。
