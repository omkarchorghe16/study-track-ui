# Ideas from other learning apps

What similar apps do, what the research says, and what StudyTrack could build from it. Looked up on 2026-12-31; features and prices change, so check
the links before building or buying anything. Nothing here is decided: agreed work goes to `study-track-api/docs/ROADMAP.md`.

The direction: learn with pictures, animation and video, and not only by reading.

## Features we could add

| # | Feature | What the learner would see | Seen in | Size | State |
|---|---|---|---|---|---|
| 1 | Play the diagram | Boxes and arrows appear one by one, each with a short sentence | ByteByteGo | Small | Idea |
| 2 | Hide and guess | Some boxes are covered; say what is missing. It comes back as a flashcard | Anki, RemNote, Quizlet | Small | Idea |
| 3 | Video in the lesson | One approved short video per subtopic, played in the page from the right minute | YouTube player | Medium | Idea |
| 4 | Topic map | The topic as a map: done is green, learning is yellow, new is grey | roadmap.sh | Medium | Idea |
| 5 | Narrated lesson | The lesson as slides with its diagram, explained by the browser's voice | NotebookLM | Medium | Idea |
| 6 | Build the diagram | Connect mixed-up boxes yourself | Brilliant (learning by doing) | Medium | Idea |
| 7 | Code player | Java code line by line, with variables and memory changing | Python Tutor | Large | Idea |
| 8 | Algorithm animations | Sorting, HashMap or trees at work with your own numbers | VisuAlgo | Large | Idea |
| 9 | System design playground | Add a cache or a server, raise the traffic, see what breaks | System design simulators | Large | Idea |

Smaller improvements:

| Improvement | State |
|---|---|
| Picture first: the diagram at the top of a lesson, with the basics beside it | Done |
| Copy button on every answer, with formatting | Done |
| Small steps: a long lesson as short cards with a quick question after each | Idea |
| The lesson's diagram next to a question's answer | Idea |
| Lessons for API and Integration Developer and AI Engineer (105 places) | Waiting for the go-ahead |

Good to know before building:

- **1 and 2** can use the 396 diagrams the lessons already have. Check first that the arrows are stored in an order that makes sense when played.
- **3** needs internet and a change of the `Content-Security-Policy` (`nginx/`), which allows the app's own files only. The YouTube player takes a `start`
  and an `end` in seconds and must be at least 200 by 200 pixels.
- **5** needs no AI and no video files: Listen already reads a lesson aloud.
- **7** could show runs recorded beforehand, so that no code of a learner has to run on the server.

## The apps

| App | What it is | What it does well | Worth knowing | Links |
|---|---|---|---|---|
| Brilliant | Courses in maths, data and computer science | No videos: every lesson is something to do, with feedback at once and simulations | Paid for full access | [Site](https://brilliant.org), [Computer science](https://brilliant.org/cs/) |
| ByteByteGo | System design for interviews | Every topic is a clear picture, many of them animated | Its course page listed 189 dollars a year or 499 once; the guides on GitHub are free | [Site](https://bytebytego.com), [Free guides](https://github.com/ByteByteGoHq/system-design-101), [Courses](https://bytebytego.com/my-courses) |
| NotebookLM (Google) | Turns your own documents into study material | Narrated video, mind maps, flashcards, quizzes, infographics | A video can take over 30 minutes to make; free accounts have limits | [Site](https://notebooklm.google.com), [Video overviews](https://blog.google/technology/google-labs/notebooklm-video-overviews-studio-upgrades/), [For students](https://blog.google/technology/google-labs/notebooklm-student-features/) |
| roadmap.sh | Learning paths for developer roles | A clickable map per role; each step is done, learning or skipped | AI tutor, courses and quizzes with a small free allowance | [Site](https://roadmap.sh), [Paid features](https://roadmap.sh/premium), [Code](https://github.com/nilbuild/developer-roadmap) |
| VisuAlgo | Animated algorithms and data structures | 24 pages, your own input, step forward and back, a quiz | Free; made at the National University of Singapore | [Site](https://visualgo.net/en), [Sorting](https://visualgo.net/en/sorting), [Trees](https://visualgo.net/en/bst) |
| Python Tutor | Shows code running | Variables and memory after each line; Java, Python, JavaScript, C and C++ | Does not show threads or asynchronous code | [Site](https://pythontutor.com), [Try it](https://pythontutor.com/visualize.html) |
| RemNote | Notes with flashcards | Covers labels in a picture for you to recall (image occlusion) | Free for up to 5 pictures | [Site](https://www.remnote.com), [Image occlusion](https://help.remnote.com/en/articles/6511625-image-occlusion-cards) |
| Anki | Flashcards with spaced repetition | The same with pictures, built in | Plain look, very strong repetition | [Site](https://apps.ankiweb.net) |
| Quizlet | Flashcards and tests | Diagram sets: a picture with labels to learn | Diagram sets need a paid plan | [Site](https://quizlet.com), [Diagram sets](https://help.quizlet.com/hc/en-us/articles/360029631292-Creating-diagram-sets) |
| Duolingo | Languages | Very short lessons, daily habit; flashcards with a picture since October 2026 | Streaks and leagues bring people back, which is not the same as understanding | [Site](https://www.duolingo.com), [October 2026](https://blog.duolingo.com/october-2026-update/) |
| System design simulators | Small, newer tools | Drag parts together, raise the load, let one fail | Known from their makers' own pages only | [How one was built](https://dev.to/code_sherpa/how-i-simulated-a-distributed-system-in-the-browser-40m4), [SystemDesignSim](https://github.com/javanhut/SystemDesignSim) |

Only looked at briefly: [Educative](https://www.educative.io) (text courses with code in the browser), [Codecademy](https://www.codecademy.com)
(coding exercises), [LeetCode](https://leetcode.com) (coding problems), [NeetCode](https://neetcode.io) (coding problems with video).

## What the research says

| Finding | What it means for us | Source |
|---|---|---|
| Words with pictures teach much more than words alone | Picture first; a diagram in every lesson | [Mayer, overview](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf) |
| With animations, what the learner does counts more than what is shown | Ask for a guess; do not only play | [Hundhausen and others, 24 studies](https://www.academia.edu/15636659/A_Meta_Study_of_Algorithm_Visualization_Effectiveness) |
| Testing yourself and spreading it over time work best; reading again helps little | Turn diagrams into flashcards | [Dunlosky and others](https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html) |
| Drawing a map yourself helps more than looking at one | Build the diagram | [Schroeder and others](https://link.springer.com/doi/10.1007/s10648-017-9403-9) |
| Short videos keep attention; parts of under 6 minutes are advised | One short clip, not a one-hour course | [Guo and others](https://up.csail.mit.edu/other-pubs/las2014-pguo-engagement.pdf) |

## What we would leave out

- **Points and leagues.** They bring people back but do not explain anything better.
- **Videos made by AI.** Slow to make and hard to correct; the narrated lesson does nearly the same with what is saved already.
