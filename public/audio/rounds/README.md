# Optional narration recordings

Manovikas can speak every level by itself. For matching built-in Malayalam
lines it first uses the bundled offline Meera or Arjun clips in
`public/audio/meera/` and `public/audio/arjun/` (chosen in Teacher Settings,
with a 0.85–1.1× pace). Other lines use the speech voices installed on the
computer (Malayalam `ml-IN` first, then a native Indian voice such as `hi-IN`
or `en-IN`).

If you would like a real teacher's voice, add MP3 recordings here using the
activity id from the Activity Library:

```
public/audio/rounds/builtin-color-identify_ml.mp3
public/audio/rounds/builtin-color-identify_en.mp3
```

Examples of built-in ids:

| Activity | File prefix |
| --- | --- |
| Identify the colour | `builtin-color-identify` |
| Tap all the red things | `builtin-color-hunt` |
| Match the colours | `builtin-color-match` |
| Find the red picture | `builtin-color-picture` |
| Colour the heart | `builtin-color-fill-heart` |
| Single click practice | `builtin-mouse-single-click` |
| Type your name | `builtin-kb-type-name` |
| Count the objects | `builtin-num-count` |

Your recordings are played before both the bundled voice packs and the
computer voice. If a file is missing, the bundled pack or speech voice is used
instead, so nothing breaks. Restart Vite or rebuild after adding a recording so
it is discovered.

You can find the id of any custom activity in **Activity Library → View / Copy
settings** (the config JSON) or in the exported assessment metadata.
