/* Practice texts for the essay coach. One belongs to each day, and they start again after the last one.
   Every passage is in the public domain and was compared with a Project Gutenberg edition, so its words can be quoted.
   A line that holds only "…" marks words left out. `verse` keeps the line breaks.
   `example` is a model answer, shown after the student has finished. Its quotations must be in the passage (a test checks this). */
window.WS_TEXTS = [
  {
    id: "macbeth", title: "Macbeth", author: "William Shakespeare", from: "Act 5, scene 5", verse: true,
    intro: "Macbeth killed a king to take his crown. Now he hears that his wife is dead.",
    text: `Tomorrow, and tomorrow, and tomorrow,
Creeps in this petty pace from day to day,
To the last syllable of recorded time;
And all our yesterdays have lighted fools
The way to dusty death. Out, out, brief candle!
Life’s but a walking shadow, a poor player,
That struts and frets his hour upon the stage,
And then is heard no more. It is a tale
Told by an idiot, full of sound and fury,
Signifying nothing.`,
    words: [["petty", "small and not important"], ["player", "an actor"], ["struts", "walks in a proud way"], ["frets", "worries"], ["fury", "wild anger"]],
    question: "How does Shakespeare show that Macbeth has lost all hope?",
    example: {
      thesis: "In Macbeth, William Shakespeare compares life to a candle, a shadow and an actor on a stage to show that a man who kills for power is left with a life that means nothing to him.",
      point: "Macbeth now sees life as something short that leaves nothing behind.",
      evidence: "When he hears that his wife is dead, he calls life “a walking shadow” and “a poor player” who “struts and frets his hour upon the stage.”",
      analysis: "The verb “frets” makes the actor look worried and small, even while he “struts” and pretends to be great. That is also a picture of Macbeth, who played the part of a king and never felt safe in it. By giving life only one “hour,” he admits that the crown he killed for bought him almost nothing."
    }
  },
  {
    id: "caesar", title: "Julius Caesar", author: "William Shakespeare", from: "Act 3, scene 2", verse: true,
    intro: "Brutus has helped to kill Caesar. Antony was Caesar’s friend, and he speaks to the crowd at the funeral.",
    text: `He was my friend, faithful and just to me;
But Brutus says he was ambitious,
And Brutus is an honourable man.
He hath brought many captives home to Rome,
Whose ransoms did the general coffers fill.
Did this in Caesar seem ambitious?
When that the poor have cried, Caesar hath wept;
Ambition should be made of sterner stuff.
Yet Brutus says he was ambitious,
And Brutus is an honourable man.`,
    words: [["ambitious", "wanting power very much"], ["honourable", "honest and good"], ["captives", "prisoners"], ["ransoms", "money paid to free prisoners"], ["general coffers", "the city’s money"], ["sterner", "harder"]],
    question: "How does Antony turn the crowd against Brutus?",
    example: {
      thesis: "In Julius Caesar, William Shakespeare lets Antony repeat kind words about Brutus until they sound like insults, which shows that a clever speaker can turn a crowd without one open attack.",
      point: "Antony praises Brutus so often that the praise stops sounding true.",
      evidence: "Each time he gives an example of Caesar’s kindness, he adds that “Brutus is an honourable man.”",
      analysis: "The first time, “honourable” sounds polite. By the second time, the crowd has just heard that Caesar “wept” for the poor, so the word no longer fits the man who killed him. Antony never calls Brutus a liar. He lets the listeners reach that idea alone, and people hold on to an idea harder when they think it is their own."
    }
  },
  {
    id: "hope", title: "Hope is the thing with feathers", brief: "a poem about hope", author: "Emily Dickinson", from: "The whole poem", verse: true, short: true,
    intro: "Dickinson lived a quiet life in Massachusetts and wrote almost 1,800 poems. Few were printed before she died.",
    text: `Hope is the thing with feathers
That perches in the soul,
And sings the tune without the words,
And never stops at all,

And sweetest in the gale is heard;
And sore must be the storm
That could abash the little bird
That kept so many warm.

I’ve heard it in the chillest land,
And on the strangest sea;
Yet, never, in extremity,
It asked a crumb of me.`,
    words: [["perches", "sits, like a bird on a branch"], ["gale", "a very strong wind"], ["sore", "here: terrible"], ["abash", "take away someone’s courage"], ["extremity", "a time of great danger"]],
    question: "What does Dickinson think hope is like?",
    example: {
      thesis: "In “Hope is the thing with feathers,” Emily Dickinson describes hope as a small bird singing in a storm to show that it is strongest when life is hardest and asks for nothing in return.",
      point: "Hope does its best work in bad times.",
      evidence: "The bird’s song is “sweetest in the gale,” and it has “kept so many warm.”",
      analysis: "A “gale” is loud enough to hide a small bird’s song, so it is strange that Dickinson calls the song “sweetest” there. She means that people hear hope most clearly when they need it. The word “warm” then turns a sound into something like a blanket, which shows that hope can protect people even though it can’t stop the storm."
    }
  },
  {
    id: "frankenstein", title: "Frankenstein", author: "Mary Shelley", from: "Chapter 10",
    intro: "The creature finds Victor Frankenstein, the man who made him and then ran away.",
    text: `Remember that I am thy creature; I ought to be thy Adam, but I am rather the fallen angel, whom thou drivest from joy for no misdeed. Everywhere I see bliss, from which I alone am irrevocably excluded. I was benevolent and good; misery made me a fiend. Make me happy, and I shall again be virtuous.`,
    words: [["bliss", "great happiness"], ["irrevocably", "in a way that can never change"], ["benevolent", "kind"], ["misery", "great unhappiness"], ["fiend", "a cruel, evil creature"]],
    question: "Who is to blame for what the creature becomes?",
    example: {
      thesis: "In Frankenstein, Mary Shelley gives the creature the voice of an abandoned child to show that people often learn cruelty from those who should have cared for them.",
      point: "The creature says that he was good until his maker turned him away.",
      evidence: "He tells Victor, “I was benevolent and good; misery made me a fiend.”",
      analysis: "The sentence is split in two, with “good” on one side and “fiend” on the other, and only “misery” stands between them. The verb “made” matters too, because Victor is the one who makes things in this novel. Shelley uses it to hand the blame back to him: he made the body, and then his rejection made the monster."
    }
  },
  {
    id: "road", title: "The Road Not Taken", author: "Robert Frost", from: "Two parts of the poem", verse: true, short: true,
    intro: "A traveler stops in a forest where one road becomes two. He looks at the first road for a long time.",
    text: `Then took the other, as just as fair,
And having perhaps the better claim,
Because it was grassy and wanted wear;
Though as for that the passing there
Had worn them really about the same,
…
I shall be telling this with a sigh
Somewhere ages and ages hence:
Two roads diverged in a wood, and I—
I took the one less traveled by,
And that has made all the difference.`,
    words: [["the better claim", "a better reason to choose it"], ["wanted wear", "needed more people to walk on it"], ["hence", "from now"], ["diverged", "went in different directions"]],
    question: "Does the speaker tell the truth about his choice?",
    example: {
      thesis: "In “The Road Not Taken,” Robert Frost lets the speaker change his story about two equal roads to suggest that people invent the reasons for their choices after they have made them.",
      point: "What the speaker plans to say does not match what he saw.",
      evidence: "In the forest he notices that both roads are worn “really about the same,” yet one day he will say that he “took the one less traveled by.”",
      analysis: "The word “really” sounds like a person being honest with himself, so the reader trusts that the roads were equal. That makes the later claim look like a better story, not a better memory. Frost also has him tell it “with a sigh,” which hints that he needs the story because he still wonders about the other road."
    }
  },
  {
    id: "ozymandias", title: "Ozymandias", author: "Percy Bysshe Shelley", from: "The end of the poem", verse: true, short: true,
    intro: "A traveler describes a statue in the desert. Only its legs and its broken face are left.",
    text: `And on the pedestal these words appear:
“My name is Ozymandias, king of kings:
Look on my works, ye Mighty, and despair!”
Nothing beside remains. Round the decay
Of that colossal wreck, boundless and bare
The lone and level sands stretch far away.`,
    words: [["pedestal", "the block a statue stands on"], ["ye Mighty", "you powerful people"], ["despair", "lose all hope"], ["decay", "what is left when something falls apart"], ["colossal", "extremely big"], ["boundless", "without an end"]],
    question: "What does the broken statue say about power?",
    example: {
      thesis: "In “Ozymandias,” Percy Bysshe Shelley sets a king’s proud words beside his ruined statue to show that power cannot last, however loudly a ruler demands to be remembered.",
      point: "The king’s boast now proves the opposite of what he wanted.",
      evidence: "The statue still orders, “Look on my works, ye Mighty, and despair!” but the next line answers, “Nothing beside remains.”",
      analysis: "Ozymandias wanted other kings to “despair” because his city was so great. Now they would despair for a different reason, since even the greatest city can disappear. Shelley puts the short sentence “Nothing beside remains” right after the boast, and the sudden silence does to the king’s voice what the sand has done to his city."
    }
  },
  {
    id: "poison", title: "A Poison Tree", author: "William Blake", from: "The whole poem", verse: true, short: true,
    intro: "The speaker is angry with two people. He tells only one of them.",
    text: `I was angry with my friend:
I told my wrath, my wrath did end.
I was angry with my foe:
I told it not, my wrath did grow.

And I watered it in fears
Night and morning with my tears,
And I sunned it with smiles
And with soft deceitful wiles.

And it grew both day and night,
Till it bore an apple bright,
And my foe beheld it shine,
And he knew that it was mine,—

And into my garden stole
When the night had veiled the pole;
In the morning, glad, I see
My foe outstretched beneath the tree.`,
    words: [["wrath", "great anger"], ["foe", "enemy"], ["deceitful wiles", "tricks that hide the truth"], ["beheld", "saw"], ["stole", "here: went in secretly"], ["veiled the pole", "made the sky dark"]],
    question: "What happens to anger that we hide?",
    example: {
      thesis: "In “A Poison Tree,” William Blake turns hidden anger into a tree with deadly fruit to show that anger is most dangerous when a person enjoys feeding it in secret.",
      point: "The speaker looks after his anger as if it were a plant.",
      evidence: "He “watered it in fears” and “sunned it with smiles” until it grew “an apple bright.”",
      analysis: "Water and sun are what a gardener gives to something he loves, so these verbs make the speaker’s anger look patient and planned. The “smiles” are the worst part, because his enemy can’t see the danger. By the time the apple is “bright,” the anger looks like a gift, and that is how it kills."
    }
  },
  {
    id: "carol", title: "A Christmas Carol", author: "Charles Dickens", from: "Stave 1",
    intro: "Dickens introduces Ebenezer Scrooge, a rich man who hates to spend money.",
    text: `Oh! But he was a tight-fisted hand at the grind-stone, Scrooge! a squeezing, wrenching, grasping, scraping, clutching, covetous, old sinner! Hard and sharp as flint, from which no steel had ever struck out generous fire; secret, and self-contained, and solitary as an oyster. The cold within him froze his old features, nipped his pointed nose, shrivelled his cheek, stiffened his gait; made his eyes red, his thin lips blue; and spoke out shrewdly in his grating voice.`,
    words: [["tight-fisted", "not willing to spend money"], ["covetous", "always wanting more"], ["flint", "a hard stone used to make fire"], ["solitary", "alone"], ["shrivelled", "made dry and small"], ["gait", "the way a person walks"]],
    question: "How does Dickens show what greed has done to Scrooge?",
    example: {
      thesis: "In A Christmas Carol, Charles Dickens describes Scrooge as a frozen man to show that greed hurts the greedy person first, because it shuts out everyone who could bring warmth.",
      point: "Scrooge’s coldness comes from inside him.",
      evidence: "Dickens writes that “the cold within him froze his old features” and “stiffened his gait.”",
      analysis: "The word “within” matters, because winter usually comes from outside. Here the weather is Scrooge’s own character, and it attacks him first: it is his face that “froze” and his walk that “stiffened.” He has kept all his money and lost the easy use of his own body, so his greed has made him poor in a way he can’t count."
    }
  },
  {
    id: "pride", title: "Pride and Prejudice", author: "Jane Austen", from: "Chapter 1",
    intro: "These are the first lines of the novel. A rich young man is about to move in near a family with five daughters.",
    text: `It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.

However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.`,
    words: [["universally acknowledged", "accepted by everyone"], ["a good fortune", "a lot of money"], ["in want of", "in need of"], ["rightful property", "something a person has the right to own"]],
    question: "What is Austen laughing at?",
    example: {
      thesis: "At the start of Pride and Prejudice, Jane Austen states a family’s wish as if it were a law of nature to show how the need for money can turn love into business.",
      point: "The narrator pretends to agree with the families she is laughing at.",
      evidence: "She calls it “a truth universally acknowledged” that a rich single man “must be in want of a wife.”",
      analysis: "“Universally” is a word for science, and it is far too big for gossip about a new neighbor. The joke gets sharper with “must be in want,” because nobody has asked the man. The daughters are the ones who need his money, so Austen shows people hiding what they need behind what they claim to know."
    }
  },
  {
    id: "eyre", title: "Jane Eyre", author: "Charlotte Brontë", from: "Chapter 23",
    intro: "Jane is a poor teacher. She thinks that Mr. Rochester, her rich employer, will marry someone else, and she tells him she must leave.",
    text: `Do you think, because I am poor, obscure, plain, and little, I am soulless and heartless? You think wrong!—I have as much soul as you,—and full as much heart!
…
I am no bird; and no net ensnares me; I am a free human being with an independent will, which I now exert to leave you.`,
    words: [["obscure", "not known or important"], ["plain", "not beautiful"], ["ensnares", "catches in a trap"], ["will", "the power to choose"], ["exert", "use"]],
    question: "How does Jane make herself Rochester’s equal?",
    example: {
      thesis: "In Jane Eyre, Charlotte Brontë lets a poor teacher answer her rich employer without fear to argue that a person’s worth comes from the soul and not from money or looks.",
      point: "Jane refuses to be treated as something that a man can catch and keep.",
      evidence: "She tells Rochester, “I am no bird; and no net ensnares me.”",
      analysis: "People keep a bird because it is pretty, and a “net” belongs to a hunter. Jane says no to both pictures, so Rochester can be neither her owner nor her hunter. She then calls herself “a free human being,” and the plain word “human” does the work: it is the one title that a teacher and a rich man share."
    }
  },
  {
    id: "gatsby", title: "The Great Gatsby", author: "F. Scott Fitzgerald", from: "Chapter 9",
    intro: "Gatsby spent years trying to win back Daisy, a woman he once loved. Now he is dead, and Nick, his neighbor, looks at Gatsby’s house.",
    text: `He had come a long way to this blue lawn, and his dream must have seemed so close that he could hardly fail to grasp it. He did not know that it was already behind him, somewhere back in that vast obscurity beyond the city, where the dark fields of the republic rolled on under the night.
…
So we beat on, boats against the current, borne back ceaselessly into the past.`,
    words: [["grasp", "take hold of"], ["obscurity", "darkness"], ["beat on", "keep going with great effort"], ["current", "the way the water moves"], ["borne", "carried"], ["ceaselessly", "without stopping"]],
    question: "What does Fitzgerald say about chasing a dream?",
    example: {
      thesis: "In The Great Gatsby, F. Scott Fitzgerald compares people to boats fighting a current to show that a dream built on the past pulls a person backward, however hard they work for it.",
      point: "Gatsby chases something that is already gone.",
      evidence: "Nick says that the dream seemed “so close that he could hardly fail to grasp it,” although “it was already behind him.”",
      analysis: "The word “grasp” gives Gatsby hands that reach forward, while “behind” puts the dream at his back, so he is reaching the wrong way. Nick adds that Gatsby “did not know,” which makes him sad and not foolish. Then the last line changes “he” to “we,” and Gatsby’s mistake belongs to everyone who wants something back."
    }
  },
  {
    id: "douglass", title: "Narrative of the Life of Frederick Douglass", brief: "Frederick Douglass", author: "Frederick Douglass", from: "Chapter 6",
    intro: "Douglass was born into slavery. His master, Mr. Auld, has just said that a slave who can read can’t be controlled.",
    text: `From that moment, I understood the pathway from slavery to freedom.
…
Though conscious of the difficulty of learning without a teacher, I set out with high hope, and a fixed purpose, at whatever cost of trouble, to learn how to read.
…
What he most dreaded, that I most desired. What he most loved, that I most hated.`,
    words: [["conscious of", "knowing about"], ["a fixed purpose", "a plan that will not change"], ["at whatever cost", "even if it is very hard"], ["dreaded", "feared"], ["desired", "wanted"]],
    question: "Why does reading mean freedom to Douglass?",
    example: {
      thesis: "In Narrative of the Life of Frederick Douglass, Frederick Douglass sets his own wishes against his master’s fears to show that slavery needed people to know nothing, so learning to read was already an escape.",
      point: "Auld’s fear teaches Douglass what reading is worth.",
      evidence: "After Auld stops his lessons, Douglass writes, “What he most dreaded, that I most desired.”",
      analysis: "The two halves of the sentence have the same shape, so “dreaded” and “desired” face each other like two men in an argument. Auld wanted to end the lessons, but his fear worked like a map and showed Douglass where the power was. The sentence gives a master and a slave equal space, and that equality is the freedom Douglass has begun to claim."
    }
  },
  {
    id: "alice", title: "Alice’s Adventures in Wonderland", brief: "Alice in Wonderland", author: "Lewis Carroll", from: "Chapter 5",
    intro: "Alice has grown and shrunk several times today. Now she meets a Caterpillar.",
    text: `“Who are you?” said the Caterpillar.

This was not an encouraging opening for a conversation. Alice replied, rather shyly, “I—I hardly know, sir, just at present—at least I know who I was when I got up this morning, but I think I must have been changed several times since then.”

“What do you mean by that?” said the Caterpillar sternly. “Explain yourself!”

“I can’t explain myself, I’m afraid, sir,” said Alice, “because I’m not myself, you see.”`,
    words: [["encouraging", "giving hope"], ["at present", "now"], ["sternly", "in a serious, strict way"]],
    question: "What does this conversation say about growing up?",
    example: {
      thesis: "In Alice’s Adventures in Wonderland, Lewis Carroll makes a simple question impossible to answer to show that growing up can make children feel like strangers to themselves.",
      point: "Alice changes so fast that she no longer knows who she is.",
      evidence: "When the Caterpillar orders her to explain herself, she says that she can’t “because I’m not myself, you see.”",
      analysis: "People say “I’m not myself” when they feel ill, so the reader expects a polite excuse. Alice means it exactly as it sounds, because her body has changed “several times” since the morning. Carroll turns a common phrase into a real problem, and the joke shows how lonely it is when an adult demands an answer that a child doesn’t have yet."
    }
  },
  {
    id: "captain", title: "O Captain! My Captain!", author: "Walt Whitman", from: "The first part of the poem", verse: true, short: true,
    intro: "Whitman wrote this poem in 1865, after President Lincoln was killed at the end of the Civil War.",
    text: `O Captain! my Captain! our fearful trip is done,
The ship has weather’d every rack, the prize we sought is won,
The port is near, the bells I hear, the people all exulting,
While follow eyes the steady keel, the vessel grim and daring;
But O heart! heart! heart!
O the bleeding drops of red,
Where on the deck my Captain lies,
Fallen cold and dead.`,
    words: [["weather’d every rack", "lived through every storm"], ["sought", "looked for"], ["exulting", "very happy and proud"], ["keel", "the bottom of a ship"], ["vessel", "ship"], ["grim", "serious and hard"]],
    question: "How does Whitman mix victory and grief?",
    example: {
      thesis: "In “O Captain! My Captain!,” Walt Whitman puts a cheering crowd and a dead leader in one scene to show that a victory feels empty when the person who won it is gone.",
      point: "The speaker can’t join the celebration around him.",
      evidence: "On the shore he hears “the people all exulting,” but on the deck his Captain lies “fallen cold and dead.”",
      analysis: "“Exulting” is a loud, public word, and “cold” is a quiet, private one. The crowd feels the first and the speaker feels the second, although they are looking at the same ship. Whitman also makes the lines shorter after “But O heart!” as if the speaker can’t go on using the big voice of a parade, so his grief breaks the shape of the poem."
    }
  },
  {
    id: "telltale", title: "The Tell-Tale Heart", author: "Edgar Allan Poe", from: "The beginning of the story", short: true,
    intro: "The speaker is about to tell us how he killed an old man.",
    text: `True!—nervous—very, very dreadfully nervous I had been and am; but why will you say that I am mad? The disease had sharpened my senses—not destroyed—not dulled them. Above all was the sense of hearing acute. I heard all things in the heaven and in the earth. I heard many things in hell. How, then, am I mad? Hearken! and observe how healthily—how calmly I can tell you the whole story.`,
    words: [["dreadfully", "terribly"], ["mad", "here: insane"], ["dulled", "made weaker"], ["acute", "very sharp"], ["hearken", "listen"]],
    question: "Can we trust the person who tells this story?",
    example: {
      thesis: "In “The Tell-Tale Heart,” Edgar Allan Poe lets a killer defend his own mind to show that the people who are most certain of themselves can be the ones we should trust the least.",
      point: "The more the speaker says that he is sane, the more dangerous he sounds.",
      evidence: "He promises to show “how calmly” he can tell his story, just after he says, “I heard many things in hell.”",
      analysis: "He uses the word “calmly,” but the lines around it are full of dashes and cries, so his voice gives him away. He thinks that hearing “hell” proves his senses are sharp. The reader takes it the opposite way, because a healthy person would never offer that as evidence. Poe lets us see the truth before the speaker does, and that makes his confidence frightening."
    }
  }
];
