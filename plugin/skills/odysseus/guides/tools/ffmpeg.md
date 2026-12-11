# ffmpeg: joining, encoding, levelling and checking

**Use it for** every film: frames to MP4, joining shots, laying sound, levelling loudness, resizing, captions burned in, checks. This skill's scripts call it; most makers never type it. **Not for** creative editing by hand (Resolve, Kdenlive).

**Licence and install.** Free and open source (LGPL or GPL by build): https://ffmpeg.org/download.html. `doctor.mjs` says if it is installed.

## The commands this skill relies on

- **Frames to a web MP4:** `ffmpeg -framerate 30 -i frames/frame_%04d.png -c:v libx264 -pix_fmt yuv420p -crf 16 picture.mp4`
- **Transparent overlay:** `ffmpeg -framerate 30 -i frames/frame_%04d.png -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le overlay.mov`
- **Join shots of the same size and codec:** a list file (`file 'a.mp4'` per line), then `ffmpeg -f concat -safe 0 -i list.txt -c copy film.mp4`
- **Sound under picture:** `ffmpeg -i picture.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest film.mp4`
- **Loudness for the web:** `-af loudnorm=I=-14:TP=-1.5:LRA=11` (the target for each platform is in `guides/sound.md`; `mix.mjs` does this for you)
- **Vertical from a frame size:** scale and pad, never stretch: `-vf "scale=1080:-2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2"` (better: render vertical in the first place)
- **A still to check:** `ffmpeg -ss 4.5 -i film.mp4 -frames:v 1 still.png`
- **What a file is:** `ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate -of compact film.mp4`

## Method

Use the scripts first (`render.mjs`, `finish.mjs`, `mix.mjs`, `export.mjs`, `qc.mjs`); type ffmpeg only for what they do not cover. One simple command per call, so the maker can allow it once (`guides/permissions.md`).

- **60 fps from a 30 fps render:** duplicate frames (`-r 60`), not minterpolate, which breaks playback in QuickTime and Safari. Encode H.264 high profile, level 4.0.
- **GIF (footage, painted or smooth art; not pixel art):** two passes, `palettegen=stats_mode=diff` then `paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, at 960 wide and 20 or 25 fps. GIF timing counts hundredths of a second, so 15 and 30 fps hold frames unevenly. 30 s came to about 3 MB at 15 fps; expect about a third more at 20.
- **Pixel-art GIF:** never the bullet above. Scale by a whole number with `scale=iw*3:ih*3:flags=neighbor`, then `palettegen=max_colors=256:reserve_transparent=0` and `paletteuse=dither=none`, at 20, 25 or 50 fps. Never resize pixel art to a fixed width such as 960. From pixelcore (MIT).
- **Transparent output:** WebM VP9 or APNG. **Too big:** raise CRF to 23 to 28.

From huashu-design (MIT)

## Pitfalls

`yuv444p` or 10-bit H.264 that phones will not play (always `-pix_fmt yuv420p`); `-c copy` across clips with different sizes or codecs (re-encode); a frame rate change that drops or doubles frames (keep the source rate). Sound that starts with pure digital silence (an `adelay` or a padded start): ffmpeg 9.1's AAC encoder hung forever on it three times in a row on 2026-12-10; lay a -90 dB noise floor or room tone under the start instead of zeros, and give any encode a time limit.

## Styles it makes best

Every style: it is the last step of all of them.
