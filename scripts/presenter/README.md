## Import a PowerPoint lecture

Use Windows with desktop PowerPoint, Node 24 and the repository's npm dependencies. Use a trusted local file. Keep the working directory outside Git. The first command creates a fresh directory. Run both commands from the repository root in PowerShell.

```powershell
$folder = Join-Path $HOME 'Downloads/Lecture-import'
./scripts/presenter/import-powerpoint.ps1 -Path "$HOME/Downloads/Lecture.pptx" -OutputDirectory $folder
node scripts/presenter/convert.mjs $folder "Lecture title"
```

Open **Presentations** in a course. Choose **Open visual project** and select `lecture.touchstone.json`. Save a new project after editing. The browser opens the local file without uploading it. A project can contain up to 200 slides and must fit in 40 MB. The HTML player and project downloads include speaker notes.

The converter reads text runs and their coordinates from PowerPoint. A paragraph can become several editable lines. It copies plain rectangular shapes, image backgrounds and layout objects. It exports grouped artwork and existing diagrams as images. It uses solid fills for gradients. It adjusts text that would cross a divider or footer. Check the result before teaching. It does not transfer PowerPoint transitions, animations, embedded applications or notes.

The ZIP contains an independent Presenter.js project. Extract it and run `npm install` followed by `npm run editor` from that directory. The editor writes changes into the local TypeScript files. Those edits do not sync to Touchstone. Run the editor only on your own machine. The PowerPoint file, intermediate files and both exports can contain private course material.
