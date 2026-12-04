# Promote guide

A posted video is found in two ways. The platform tests it on a few viewers and shows it to more if they watch, and people pass it on. Promotion helps both: it gets the first viewers to be the right ones, and it gives people a reason to share. It is not advertising, and it can't save a video nobody wants to watch. This guide covers the first hour, cut-downs, posting natively on other platforms, sharing in communities, comments, collaborations, the long tail, and what never to do, at three levels.

```sh
node scripts/promote.mjs --plan project-folder              # a dated plan from two days before posting to two months after
node scripts/promote.mjs --cuts script.txt --n 3 --seconds 30   # the moments of a long video that work as short clips
node scripts/promote.mjs --check post.txt                   # spam and slop in a share post, caption or pinned comment
```

## What promotion can and can't do

| It can | It can't |
|---|---|
| Put the video in front of the people it was made for | Make a weak video hold viewers |
| Give the platform good first signals: watched, shared, followed | Beat the algorithm with tricks: every platform watches for fake engagement |
| Turn one video into several posts, each native to its platform | Replace a good title, thumbnail and first second (`guides/publishing.md`) |
| Bring viewers back for the next video | Work in one day: most of it is small things done every week |

Fix the video and the packaging first. If people who see it don't click or don't stay, more promotion shows a weak video to more people.

## The first hour

- **Post when your viewers are online.** Your analytics show the hours (YouTube Studio: Audience, "When your viewers are on YouTube").
- **Pin a comment that starts a talk:** a real question, a correction, a detail that didn't fit, or a link to part 2.
- **Answer every real comment** in the first hour, and keep answering in the first day. A reply that adds something (a source, a story) brings more replies.
- **Share once** in the one place your viewer already talks (below), not in ten places at once.
- **Check what's broken, not what's slow.** Fix a typo, a wrong fact or a missing link at once. Don't change the title or thumbnail in the first two days because the numbers look small; they are too early to read.

## Cut-downs: one long video, several short ones

A long video holds five or ten moments that work alone. Cut them into shorts that point back to it.

```sh
node scripts/promote.mjs --cuts script.txt --n 3 --seconds 30
```

It reads the board script's times and spoken lines and finds the stretches that open on a number, a question, a turn ("but", "actually") or stakes, and that end on a strong line. It warns when a moment starts mid-thought ("And they...", "So...") and needs a new first line.

- **Each one stands alone:** its own first second, its own captions, a real ending. Don't cut a clip that only makes sense after the long video.
- **Give part of the answer, not all of it.** Tease the question, show one surprise, and point to the long video for the rest.
- **Link it.** On YouTube, set the Short's related video link to the long video (YouTube Studio on a computer). On other platforms, say it in the caption and the pinned comment.
- **Reshape, don't crop blindly.** Reframe for 9:16 so the subject stays in the middle band, and re-time captions (`guides/captions.md`).
- **The other way round works too.** Join a series of shorts into one long video with a new opening and links between the parts.

## Post natively on each platform

Post the same idea on each platform in that platform's form, not one file pasted everywhere:

| Platform | Do |
|---|---|
| YouTube | End screen and one card to the next video; Test & Compare with up to three titles or thumbnails (it picks by watch time share, not by clicks); a community post a few days later |
| YouTube Shorts | The related video link to the long one; a cover set in Studio; 2 or 3 hashtags |
| Instagram Reels | Its own cover and caption; at most five hashtags; a trial reel to test a new idea on non-followers first; a collab post with a partner so it shows on both profiles |
| TikTok | Say and write the search words; reply to comments with video replies |
| Facebook | Works with the sound off; a plain first line; shared to a group only where it really helps |

- **No other app's watermark.** Export a clean file for each platform (`guides/publishing.md`).
- **Space them out.** One platform a day over the first week lets you see which one each idea suits.

`promote.mjs --plan` lays these steps out by date from the post date in `project.json`, or from `--post`.

## Share where your viewer already talks

- **One real place:** a subreddit, a forum, a Discord, a Facebook group, a newsletter, a class. Read its rules first; many ban self-promotion or allow it one day a week.
- **Give the value in the post.** Write the surprising fact, the answer or the picture into the post itself, then the link for anyone who wants more. A post that is only a link reads as an advert.
- **Be a member before you post.** Answer other people's questions for a few weeks first.
- **Check the post:** `promote.mjs --check post.txt` flags "check out my video", "like and subscribe", "comment YES below", more than five hashtags, more than two links, a first line about you instead of the reader, and hype words.

## Comments

- **Comments are research.** Questions are the next videos; corrections go in the pinned comment and the next video's research (`guides/research.md`).
- **Reply with videos** where the platform allows it (TikTok, YouTube Shorts): a good question answered in 20 seconds is a new post.
- **Heart and pin** the comments that add something.
- **Don't argue in comments,** and don't delete fair criticism. Remove spam and abuse.

## Collaborations

- **Pick by viewer, not by size:** a creator whose viewers would like your video, a little bigger or the same size as you.
- **Offer something:** a guest part in their video, a reply video, a shared post, research or animation they need.
- **Make it native to both:** an Instagram collab post shows on both profiles; on YouTube, a part in each other's videos with links both ways.
- **One clear ask** in a short message with a link to one video that shows you can deliver.

## The long tail

Most good videos keep finding viewers for months, mostly through search, suggestions and playlists.

- **Link it from the next related video** (a card, the end screen, the description) and put it in a playlist or series page.
- **Refresh, don't repost:** after a month, if people who click stay but few click, change the thumbnail or title once (`guides/measure.md`).
- **Answer late comments.** A reply months later still brings the viewer back.

## Never

- Bought views, likes, followers or comments. Platforms remove them and the false viewers teach the system to show your videos to the wrong people.
- Follow-for-follow, like-for-like, comment pods.
- The same link pasted into many groups, or comments on other channels that only advertise yours.
- Engagement bait ("comment YES if...", "tag three friends"). Meta and others push it down.
- Misleading titles or thumbnails to get clicks the video doesn't pay back.

## No slop in promotion

- No "new video out now!!!" posts with nothing in them.
- No hashtag walls.
- No generic AI-written captions and replies: they read as a bot.
- No posting the same cut on every platform the same day with the same words.

## Check after the first week

1. The pinned comment is there and every real comment in the first day was answered.
2. At least one cut-down (or the native post on a second platform) is out, linked back.
3. One share in one real community, with value in the post.
4. Nothing bought, no engagement bait (`promote.mjs --check` passes).
5. The week's numbers are logged (`project.mjs log`, `guides/measure.md`).

**Hand on to measure:** the live links, the posts and what you did on which day.

## Levels

**First video.** Post at your viewers' hour, pin a question, answer every comment in the first hour. Share it once in one place where your viewer already talks, with the interesting part in the post.

**Getting good.** A `promote.mjs --plan` for every video. Two or three cut-downs from every long video with the related video link. Native posts on a second platform. Video replies to good questions.

**Pro.** A promotion plan written with the brief. Cut-downs chosen from the retention line (the rewatched parts). Regular collaborations, a newsletter or community of your own, playlists and series pages that link everything, and a log of which kind of post brought viewers who stayed.
