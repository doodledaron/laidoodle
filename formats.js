// What each kind of jam says on its jam page.
// A jam picks one with the Events tab's `format` column. Empty (or a name not listed here) = 'doodle'.
// To add a new kind of jam: copy a block below, give it a new name, and type that name in the sheet.
//
// Fields (all optional except materials):
//   tag        – a small pink sticker by the title, e.g. "not a doodle jam!"
//   materials  – the tape under the title
//   steps      – how it works, as numbered steps: { title, when, items: [[bold, note], …] }
//   howItWorks – or a plain paragraph instead of steps (HTML allowed: <mark> for highlights)
//   bring      – the "bring your own (optional)" block: { note, items: [...], noMess }
//   inspo      – example photos: { title, note, credit, photos: [{ src, label }], tag: [question, answer] }

window.LD_FORMATS = {
  doodle: {
    materials: 'materials provided: papers, crayons & marker pens',
    howItWorks: "<mark>I'll provide papers, crayons and marker pens.</mark> it'll be 1 long table or a few. <mark>feel free to move your table around</mark> and make yourself home. no one is forced to share stories, no pressure to TALK &amp; SOCIALIZE.",
    bring: {
      note: 'feel free to bring your own too, coz sharing is caring ♡',
      items: ['markers / pens', 'pencils', 'anything u like'],
      noMess: 'no watercolors or anything messy please',
    },
  },

  'vision-board': {
    tag: 'not a doodle jam!',
    materials: 'materials provided: glue, scissors, paper, books & magazines',
    steps: [
      {
        title: 'first, sip', when: 'about twenty mins',
        items: [
          ['mingle around', 'say hi, grab a glass'],
          ['kombucha tasting session', 'try every goodnosh flavour'],
          ['order yours!', 'pick ur fave to sip through the jam · ✓ included in ur ticket'],
        ],
      },
      {
        title: 'then, jam', when: 'till 5pm',
        items: [
          ['vision boards together', 'daron facilitates, but in a jam we make it together'],
          ['mingle + share ur boards', "walk around, see everyone's next year · yap time!!"],
        ],
      },
    ],
    bring: {
      note: 'your art materials, magazines, books to use on your vision board ✂',
      items: [],
    },
    inspo: {
      title: 'some inspo',
      note: 'vision boards can look like anything',
      photos: [
        { src: 'assets/formats/vision-board/magazine-words.jpg', label: 'magazine words' },
        { src: 'assets/formats/vision-board/photos-quotes.jpg', label: 'photos + quotes' },
        { src: 'assets/formats/vision-board/pinterest-vibes.jpg', label: 'pinterest vibes' },
      ],
      tag: ['wanna bring ur own things to cut out?', 'feel free to!'],
      credit: 'example boards: pinterest & the travel tester',
    },
  },
};
