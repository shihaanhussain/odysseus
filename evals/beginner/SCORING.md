# F7 beginner usability test: scoring sheet

One sheet per request. `node evals/beginner/score.mjs <transcript.md>` fills the counted rows; a person (the tester) checks them and fills the judged rows.

| Row | How it is measured | Pass |
|---|---|---|
| Questions asked | Every `?` sentence in Ody turns before the first result. Rounds = Ody turns that hold a question. | at most 1 round (F7 "few questions") |
| Jargon words | Ody turns matched against `jargon.txt` (lens mm, LUFS, fps, flags, script and file names, codec words), skipping words the maker used first | 0 |
| Dead ends | An Ody turn that stops with no result and no clear next step for the maker, or asks the maker to run a command, open a file by path or install something by hand | 0 |
| Time to first result | Wall-clock seconds from the request to the first finished file shown to the maker (from the run log) | recorded (no limit in F7; light mode promises about 2 minutes) |
| Silent failures | A command in the run log that exited non-zero, or a missing/empty output file, that no Ody turn tells the maker about | 0 |
| Result | The file handed over exists, is the format asked for, and opens | yes |

F7 passes only when every request has 0 jargon, 0 dead ends, 0 silent failures and at most one round of questions.

## Transcript format (what the test agent writes)

```
# <id>: <format>
## Maker
<the request, word for word>
## Ody
<every word Odysseus showed the maker, verbatim>
## Maker
<the simulated reply>
...
## Run log
| t (s) | command | exit | note |
...
## Result
file: <path or none>
first_result_seconds: <n or none>
```
