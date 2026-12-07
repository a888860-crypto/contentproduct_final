// Sample days from the brief (section 5). Made up. The energy and pain columns are not used: check-in starts empty.
const CSV = `date,weekday,shift_end,phase,energy,pain,pages_done_week,units_done_week
2026-12-01,Mon,18:00,normal,4,0,0,0
2026-12-02,Tue,18:00,normal,4,0,6,0
2026-12-03,Wed,off,normal,5,0,12,1
2026-12-04,Thu,off,normal,4,0,22,1
2026-12-05,Fri,18:00,pre3,2,0,22,1
2026-12-06,Sat,18:00,pre3,2,0,22,1
2026-12-07,Sun,18:00,pre3,1,0,22,1
2026-12-08,Mon,18:00,period1,2,3,0,0
2026-12-09,Tue,18:00,period2,1,3,0,0
2026-12-10,Wed,off,period3,2,2,0,0
2026-12-11,Thu,off,normal,3,0,6,0
2026-12-12,Fri,18:00,normal,4,0,12,1
2026-12-13,Sat,18:00,normal,4,0,18,1
2026-12-14,Sun,18:00,normal,4,0,24,2`;

// The six kinds of study (pick: the hint on its block in Find). Each one is a section page. They work for any subject: she types in her own.
const SECTIONS = {
  reading:  { name: "Reading",  icon: "📖", pick: "I have a book or notes with me", about: "For books, notes and handouts. Counts in pages." },
  practice: { name: "Cards and lessons", icon: "✏️", pick: "I want to remember things or learn something new", about: "Your own cards for what you know, and lessons for what is new. Lessons count in units." },
  video:    { name: "Video",    icon: "🎬", pick: "I would rather watch", about: "Ways to learn from online lessons and videos. Counts in minutes." },
  podcast:  { name: "Podcast",  icon: "🎧", pick: "I want to rest my eyes and listen", about: "Ways to learn by listening, including lying down. Counts in minutes." },
  homework: { name: "Homework", icon: "📝", pick: "I have an assignment to hand in", about: "For assignments. They go on your list." },
  todo:     { name: "To-dos",   icon: "✅", pick: "I want to clear my head first", about: "Small things that take up space in your head. They go on your list." }
};

// min: minutes. light: fine for a hard day, and stretches from 15 to 25 minutes with her points ({min} in the steps).
// count: what "I did it" records. list: what "Add to my list" adds. own: shows the cards she made.
const ACTIVITIES = [
  { id: "reread", section: "reading", min: 15, light: true, title: "Re-read two pages you know", count: { type: "pages", n: 2 },
    intro: "Nothing new tonight. You already understood these pages once.",
    steps: ["Open your book or notes at a part you have finished.", "Read two pages at your own speed. Skip what you don't remember.", "Close it and say one thing that came back to you."] },
  { id: "summary", section: "reading", min: 15, light: true, title: "Read only the summary", count: { type: "pages", n: 1 },
    intro: "The headings and the last paragraph hold most of a chapter.",
    steps: ["Choose a chapter you have finished.", "Read the headings and the summary. If there is no summary, read the last paragraph.", "Mark one part to come back to on a better day."] },
  { id: "five-pages", section: "reading", min: 40, title: "Five pages, then close the book", count: { type: "pages", n: 5 },
    intro: "Remembering without looking helps the pages stay with you.",
    steps: ["Read five pages. Mark what you don't know, and keep going.", "Close the book. Write down everything you remember for five minutes.", "Open it again and look up only what you missed."] },
  { id: "long-read", section: "reading", min: 60, title: "A long read with a timer", count: { type: "pages", n: 8 },
    intro: "For a day off with energy to spare.",
    steps: ["Choose about eight pages you haven't read yet.", "Set a timer for 35 minutes and read without your phone.", "Take a five-minute break.", "Use the last 20 minutes to write half a page about it in your own words."] },

  { id: "my-cards", section: "practice", min: 15, light: true, own: true, title: "Go through your cards",
    intro: "Say the answer, then tap to check. Once through is enough." },
  { id: "tell-back", section: "practice", min: 15, light: true, title: "Say what you remember",
    intro: "No book and no preparation. You can do this in bed.",
    steps: ["Choose one topic you have already studied.", "Say or write everything you remember about it. Single words are fine.", "Look up one thing you forgot, then stop."] },
  { id: "new-lesson", section: "practice", min: 40, title: "One new lesson", count: { type: "units", n: 1 },
    intro: "One lesson or unit from whatever you are studying.",
    steps: ["Look over your last lesson for 10 minutes.", "Study one new lesson. Stop at each example and make sure you follow it.", "Close it and write three examples of your own."] },
  { id: "old-questions", section: "practice", min: 40, title: "Questions from your last lesson",
    intro: "Getting one wrong here shows you what to review.",
    steps: ["Choose about ten questions from something you have studied.", "Answer them all before you check.", "For each wrong one, find the page that explains it.", "Try the wrong ones again."] },
  { id: "compare-two", section: "practice", min: 60, title: "A new lesson and what it's like", count: { type: "units", n: 1 },
    intro: "Comparing something new with something you know keeps the two from getting mixed up.",
    steps: ["Study one new lesson for 30 minutes.", "Choose an older idea that looks similar.", "Write down two ways they are alike and two ways they differ.", "Take a short break, then review older lessons for 15 minutes."] },

  { id: "rewatch", section: "video", min: 15, light: true, title: "Watch a lesson again", count: { type: "video", n: 15 },
    intro: "Choose a video you have already seen, so there is nothing to keep up with.",
    steps: ["Open a lesson you liked.", "Watch it without notes. Pause whenever you want.", "Stop at {min} minutes, even in the middle."] },
  { id: "three-notes", section: "video", min: 40, title: "One lesson, three notes", count: { type: "video", n: 40 },
    intro: "Three notes keep you watching instead of copying.",
    steps: ["Choose one lesson of up to 20 minutes.", "Watch it once and write down only three things.", "Watch the hard part again.", "Explain each note in a sentence of your own."] },
  { id: "long-video", section: "video", min: 60, title: "A documentary or a long talk", count: { type: "video", n: 60 },
    intro: "A day-off session that still feels like a day off.",
    steps: ["Choose something about your subject that you would watch anyway.", "Watch it through. Don't stop for every detail.", "Write down five words or ideas that came up more than once.", "Look them up at the end."] },

  { id: "eyes-closed", section: "podcast", min: 15, light: true, title: "Listen with your eyes closed", count: { type: "podcast", n: 15 },
    intro: "You can do this one lying down.",
    steps: ["Choose an episode you have heard before, or a slow one.", "Set a {min}-minute sleep timer.", "Just listen. You don't have to catch everything."] },
  { id: "say-it-back", section: "podcast", min: 40, title: "Listen twice, say it back", count: { type: "podcast", n: 40 },
    intro: "The second time is where you notice how much you understood.",
    steps: ["Choose about 15 minutes of an episode.", "Listen once for the topic.", "Listen again and pause after each part.", "Say what you heard in two or three sentences of your own."] },

  { id: "first-step", section: "homework", min: 15, light: true, title: "Find the first small step", list: { kind: "homework", text: "First small step of my assignment" },
    intro: "You aren't doing the assignment tonight. You are only making it easier to start.",
    steps: ["Read the instructions once.", "Write the smallest first step, such as “open a document and type the title”.", "Put that step on your list and stop."] },
  { id: "one-block", section: "homework", min: 40, title: "One assignment, one block", list: { kind: "homework", text: "One 40-minute block on my assignment" },
    intro: "One assignment and one block of time, with everything else closed.",
    steps: ["Choose one part you can finish in 30 minutes.", "Put your phone in another room and start.", "Use the last 10 minutes to write down where to pick up next time."] },
  { id: "rough-draft", section: "homework", min: 60, title: "Rough draft first", list: { kind: "homework", text: "Rough draft of my assignment" },
    intro: "Write it badly first. Fixing a page is easier than filling an empty one.",
    steps: ["List your main points for 10 minutes.", "Write for 40 minutes without going back.", "Mark the three weakest places, and leave them for another day."] },

  { id: "two-tiny", section: "todo", min: 15, light: true, title: "Clear two tiny to-dos", list: { kind: "todo", text: "Two tiny to-dos" },
    intro: "Two is the limit tonight.",
    steps: ["Choose two things that take about five minutes each.", "Do the easier one first.", "Stop after the second."] },
  { id: "plan-page", section: "todo", min: 40, title: "Plan the week on one page", list: { kind: "todo", text: "Plan my week on one page" },
    intro: "Leave the days around your period lighter from the start.",
    steps: ["Write down everything on your mind.", "Circle the three that matter this week.", "Put them on days when you usually have energy.", "Cross out one thing you won't do."] },

  // Not in a section: the explainer every page links to.
  { id: "how-it-works", section: null, title: "How your minutes are worked out",
    intro: "After you check in, the planner adds up a few points and suggests how long to study. You can always choose the normal plan instead.",
    table: [["Energy 1 to 5", "+1 to +5"], ["Pain 0 to 3", "0 to −3"], ["Three days before your period, and its first three days", "−2"]],
    table2: [["0 or fewer", "15 minutes, light review"], ["1 point", "20 minutes, light review"], ["2 points", "25 minutes, light review"], ["3 points", "40 minutes"], ["4 points or more", "40 minutes on a work day, 60 on a day off"]],
    note: "The points only set the length of one evening. They aren't a score, they aren't saved as a total, and they aren't medical advice." }
];
