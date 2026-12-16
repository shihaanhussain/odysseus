# Act it yourself: body motion from a webcam onto a character

**Use it for** human motion that keyframes get wrong: a walk with a limp, a dance, a shrug, a fall, a talk with the hands. The maker acts the beat in front of a webcam or phone, and the motion goes onto a Blender or three.js character. **Not for** faces and lips (use Rhubarb or the face tools, `guides/tools/rhubarb.md`), fingers in detail, or motion a body cannot do. For AI-driven acting from a reference clip, see `guides/local-ai.md`, "Acting it yourself".

**Licence and install** (checked 2026-12-10 on each official repository or site):
- **MediaPipe Pose** (Apache-2.0; each model has its own model card): `pip install mediapipe`. One webcam or phone video, any computer. 33 body points a frame; depth is a guess.
- **FreeMoCap** (AGPL-3.0; the motion it makes is yours to use): `pip install freemocap`, then run `freemocap`. Two or more webcams give real depth; it writes 3D points and a Blender file with the skeleton moving.
- **Cascadeur** (proprietary, not open source): physics-weighted keyframes that keep balance and momentum (jumps, falls, stunts). Its free tier is non-commercial and exports no FBX or glTF; paid work needs Indie (under $100k a year) or Pro. Say so before suggesting it.

Install nothing without the maker's yes: `engines.mjs route "act it yourself"` prints the lines.

## Record

Full body in frame, plain background, even light, tight clothes, 30 fps or more, the camera still. Act each beat on its own, with a still pose before and after. Two webcams for FreeMoCap: about 90 degrees apart, both seeing the whole body. Consent: a person other than the maker signs the consent row first (`rights.mjs`).

## Onto the character

1. MediaPipe: a short Python script writes the landmarks per frame to JSON; FreeMoCap: open its Blender file.
2. Retarget onto the character's armature in Blender (a bone map: hips, spine, neck, head, upper arm, forearm, hand, thigh, shin, foot), then smooth the curves (a 3 to 5 frame filter) and fix foot slide by pinning the feet while they touch the floor.
3. Bake the action and export GLB for the hybrid route (`guides/engines.md`, "The hybrid route"), or render in Blender.
4. Check at the contact frames: feet on the floor, hands on what they hold. A jitter left in reads as fake.

## Motion you do not act

- **Sign language, recorded for real.** `node scripts/moves.mjs sign "<word>" [--rig mixamo|rigify|unreal|metahuman]` fetches one American Sign Language sign as suit-and-glove motion capture, as an FBX for that rig (Sign-Language-Mocap-Archive by StudioGalt, CC0, about 2,700 signs, fetched one at a time; the whole archive is 47 GB and is never downloaded). `--list` shows the matches first. Signs join like Mixamo clips (6 to 12 frame blends in the NLA editor), and the face and both hands stay in frame, since they carry the meaning. The archive says no sign has been checked by a Deaf signer yet: a fluent signer watches the finished shot before it ships, and a signed version of a whole video is planned with one.
- **A pose to match by eye.** `node scripts/moves.mjs pose "<words>"` saves one pose drawn from five sides (front, three-quarter, side, above, below) into `refs/board/` (shisei by wquguru, images CC0). The drawings were made by an AI model, so they are a reference to pose the rig by, never a picture in the film.
- **Motion from a sentence (opt-in, a big graphics card).** NVIDIA Kimodo turns a text prompt into body motion (code Apache-2.0; its SOMA and G1 models allow commercial use, its SMPL-X model is non-commercial). It needs about 17 GB of graphics memory and writes NPZ joint rotations, which a short Blender script moves onto the rig; the KimodoUnityBridge wrapper is Unity only. Offer it only when acting it yourself and Mixamo both cannot give the move, and say the licence of the model it would use.

## Pitfalls

Limbs that swap when the body turns side-on (record facing the camera, or use two cameras); feet that slide; a wobble from a handheld phone; motion too big for a small character (scale the root, not the limbs).
