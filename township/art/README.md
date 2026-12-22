# The characters

The six people who explain the game. Their pictures were made on 2026-12-22 with OpenAI's image generator, through the Codex command line, from the descriptions below. They are original
characters: no existing person or franchise was asked for. The user chose this painted style from a sample picture, in place of a first set in pixel art; the sample was described in words, not sent. Everybody
is an adult (Pip is an animal) and fully dressed: keep it so.

| Folder | Holds |
|---|---|
| `sheets/` | the paintings, 1536 x 1024, three moods side by side |
| `portraits/` | each figure cut out and lined up (made by `tools/portraits.py`; the game embeds these through `js/packs/base/portraits.js`) |

## To add or redraw one

1. Write what they look like, as below. Keep the first and last paragraph the same, so that they match the others.
2. Run it from an empty folder: `codex exec --skip-git-repo-check -s read-only -c 'approval_policy="never"' - < prompt.txt`. Begin the prompt with "Make ONE image with your built-in image_gen tool. Do not run any shell command."
3. The picture lands in `~/.codex/generated_images/<session id>/`. Copy it to `sheets/<name>.png`.
4. `python3 township/tools/portraits.py`, then see "Somebody who speaks" in `docs/CONTENT.md`. Somebody painted smaller than the rest gets a line in `ZOOM` in that tool.

Look at hands, and at anything held: the first captain had a sword with a handle at both ends.

## The words used

**First paragraph, the same for all:**

A character sheet for a fantasy town-building game. One original character shown three times side by side at exactly the same size, pose framing and costume: from the top of the head down to the waist, facing slightly to the right, evenly spaced in three equal columns, with clear empty space between them and all round, nothing cut off at the sides or top, arms kept close to the body.

**Last paragraph, the same for all:**

Style: highly polished modern anime fantasy illustration, elegant painterly semi-realistic rendering as on a premium character card. Fine delicate line art; smooth luminous skin with a soft blush; large jewel-like eyes with finely detailed, glowing irises; long glossy hair painted strand by strand with bright silky highlights and a few loose wisps; costume richly decorated with intricate antique-gold filigree trim and faceted teal and violet crystals; soft dappled sunlight, as through leaves, falling across hair and clothes; airy, slightly cool palette with deep black and gold accents. Smooth and high-resolution, NOT pixel art, no thick outlines.
The character is dignified and tastefully dressed, the costume fully covering chest, midriff and shoulders. An original design, not resembling any existing franchise character.
Background: fully transparent. No text, border, frame, shadow, petals or scenery. Landscape, 1536x1024.

**steward**

The three expressions, left to right: (1) calm, friendly smile; (2) delighted, eyes closed with joy; (3) worried and urgent, one hand raised in warning.
The character: Elowen, the mayor's steward. A beautiful, elegant adult woman of about 28, long wavy chestnut hair with a thin side braid and a golden leaf hairpin, emerald eyes, a high-collared emerald and black dress coat with long sleeves and gold filigree over a cream blouse with a teal crystal brooch, holding a leather ledger and a white quill.

**captain**

The three expressions, left to right: (1) calm, confident half-smile, arms at his sides; (2) triumphant grin, one gauntleted fist raised beside his shoulder; (3) stern battle shout, brows drawn, one open gauntleted hand raised in a commanding gesture. No sword or other weapon anywhere.
The character: Captain Rowan, commander of the town guard. A strikingly handsome adult man of about 32, SHORT tousled glossy black hair that ends above the collar, light stubble, steel-blue eyes, a small scar on one eyebrow, ornate dark steel breastplate and pauldrons with gold filigree and a teal crystal, a deep crimson cape and a golden lion badge.

**priestess**

The three expressions, left to right: (1) gentle, kind smile; (2) radiant, joyful, hands clasped; (3) sad and concerned, looking up.
The character: Liora, elven keeper of the temple. A beautiful, graceful adult elf woman, looking about 28, with very long silver-white hair, a woven side braid, pointed ears with violet crystal drop earrings, vivid sapphire-blue eyes, a high-collared long-sleeved white and black temple robe with gold filigree and sun embroidery, a teal crystal at the collar, a slim golden circlet, holding a softly glowing lantern.

**merchant**

The three expressions, left to right: (1) charming, friendly smile; (2) overjoyed, eyes shining, holding up a gold coin; (3) worried, wincing, hand on his cheek.
The character: Lucian, the travelling merchant. A handsome, dashing adult man of about 27, shoulder-length wavy golden-blond hair tied back with a ribbon, violet eyes, an elegant plum and black brocade waistcoat with gold filigree over a buttoned white shirt with a cravat and an amethyst pin, a wide feathered hat, a satchel strap across his chest.

**guildmaster**

The three expressions, left to right: (1) sly, playful smile; (2) laughing happily, one hand giving a thumbs up; (3) serious, warning look, finger raised.
The character: Sable, master of the adventurers' guild. A beautiful, charismatic adult woman of about 30 with warm deep brown skin, long glossy black braids with gold rings, amber eyes, teal crystal earrings, a midnight-blue hooded travelling cloak with gold filigree over a closed black leather jacket and a wine-red scarf, a rolled dungeon map tucked under one arm.

**mascot**

The three expressions, left to right: (1) happy, curious look; (2) overjoyed, front paws in the air, eyes closed with joy; (3) startled, ears flat, big round eyes.
The character: Pip, the town's mascot. A very cute small round fox-like creature (an animal, not a person) with huge sparkling amber eyes, very fluffy cream and orange fur painted strand by strand, big soft ears with leaf-green tips, a bushy tail, a small blue silk scarf with gold trim and a teal crystal clasp, and an oversized leather messenger bag with gold filigree.
