// "Slow Notes", an invented blog to search in the playground.
export const authors = ['Mira Holt', 'Jonas Weir', 'Selin Aras'];

export const tags = [
  { name: 'Gardens', about: 'Balconies, borders and the odd slug.' },
  { name: 'Coffee', about: 'Brewing at home, and places to drink it.' },
  { name: 'Walks', about: 'Routes that take an hour or a day.' },
  { name: 'Cities', about: 'Streets, squares and how people use them.' },
  { name: 'Recipes', about: 'What to do with the harvest.' },
  { name: 'Reading', about: 'Books for a rainy weekend.' },
];

export const pages = [
  { title: 'About', text: 'Slow Notes is a small magazine about growing things, coffee and walking. Three of us write it, on weekends.' },
  { title: 'Newsletter', text: 'One letter a month: what is in flower, one recipe and one walk. No tracking.' },
  { title: 'Contact', text: 'Write to us about your balcony, a walk we should try, or a mistake we made.' },
];

const [mira, jonas, selin] = authors;
const post = (date, title, tagList, by, excerpt, text, visibility) => ({ date, title, tags: tagList, authors: [by], excerpt, text, ...(visibility ? { visibility } : {}) });

export const posts = [
  post('2026-11-14', 'Putting the garden to bed', ['Gardens'], mira, 'Six small jobs for November, and one big one you can skip.', 'Cut back what has collapsed and leave what still stands: seed heads feed the birds until February. Mulch with leaves instead of bark. The compost heap wants a lid before the first frost.'),
  post('2026-10-03', 'A moka pot, taken seriously', ['Coffee'], jonas, 'It gets a bad name because we boil it. Here is a gentler way.', 'Start with hot water in the base and a low flame. Stop when the stream turns pale, and cool the pot under the tap. The coffee tastes of chocolate instead of burnt toast.'),
  post('2026-09-19', 'Pickling the last cucumbers', ['Recipes', 'Gardens'], selin, 'A quick brine for the ones that grew while you were away.', 'Two parts water, one part vinegar, a spoon of salt, dill and mustard seed. Slice the giants, keep the small ones whole. They are ready after three days in the fridge.'),
  post('2026-08-08', 'Shade for a hot balcony', ['Gardens', 'Cities'], mira, 'Climbing beans do more than a parasol, and you can eat them.', 'A south-facing balcony in the city reaches forty degrees in the afternoon. Runner beans on strings cool it down within six weeks. Water in the evening, and never let the pots dry out.'),
  post('2026-06-27', 'The long way to the coast', ['Walks'], jonas, 'Twenty-two kilometres, two ferries and a very good bakery.', 'The path leaves the station behind the old mill and follows the river to the dunes. Take the second ferry, not the first. The bakery closes at four, so start early.'),
  post('2026-05-16', 'What a square is for', ['Cities'], selin, 'Benches, shade and something to look at. The rest is decoration.', 'We counted people in five squares on the same Saturday. The one with movable chairs won by far. Nobody sat on the long stone bench in the sun, however much it cost.', 'members'),
  post('2026-04-11', 'Seeds worth sharing', ['Gardens'], mira, 'Eight easy plants to grow from seed you saved yourself.', 'Tomatoes, beans, lettuce and poppies come true from seed. Squash does not: it crosses with every pumpkin in the street. Dry the seed on paper, write the year on the envelope.'),
  post('2026-03-02', 'Grinders, compared by ear', ['Coffee'], jonas, 'The quiet one was not the expensive one.', 'We put seven hand grinders next to a sleeping cat. Steel burrs hum, ceramic burrs scratch. The best cup came from the cheapest grinder, with a patient arm.', 'paid'),
  post('2026-01-24', 'Five novels about gardens', ['Reading', 'Gardens'], selin, 'For the months when nothing grows but the pile next to the bed.', 'A walled garden, a lighthouse with cabbages, a park nobody owns. In each of these books a garden is where people finally say what they mean.'),
  post('2025-12-06', 'Winter light', ['Walks', 'Cities'], jonas, 'A walk of one hour, planned around a sunset at half past four.', 'Go west along the canal and come back on the other side. The low sun reaches under the bridges for ten minutes. Bring a flask of coffee and gloves you can take a photo in.'),
  post('2025-10-25', 'Quince, finally', ['Recipes'], selin, 'Hard, sour and furry. Three hours later it is pink and perfect.', 'Peel, core and cover with water, sugar and a strip of lemon. Do not hurry the oven. The colour comes in the last half hour, when you had given up on it.'),
  post('2025-09-13', 'A garden for bees', ['Gardens'], mira, 'Fewer plants, more of each, and something in flower until October.', 'Bees prefer a big patch of one flower over ten different ones. Lavender for June, oregano for August, ivy for October. Leave a corner of bare soil: most wild bees nest in the ground.'),
  post('2025-07-19', 'Cold brew without the fuss', ['Coffee', 'Recipes'], jonas, 'A jar, a night and a paper filter.', 'Eighty grams of coarse coffee to a litre of cold water. Leave it on the kitchen table overnight. Filter twice, dilute by half and add nothing at all.'),
  post('2025-06-07', 'Streets that got quieter', ['Cities'], selin, 'What happened after three cities took the cars out of one street.', 'Shops worried and then stopped worrying. Children came first, chairs second, trees last. The noise went down by half, and people started to greet each other.', 'members'),
  post('2025-05-10', 'Tomatoes in a bucket', ['Gardens'], mira, 'One plant, one bucket, one stick. That is the whole method.', 'Choose a bush variety, drill holes in the bucket and fill it with compost. Water every morning. Feed every week once you see the first flowers.'),
  post('2025-03-29', 'The hill behind the airport', ['Walks'], jonas, 'Not pretty, and still the best view of the city.', 'You cross a car park, a field and a second car park. Then the path climbs through birch trees for twenty minutes. On top you can see both rivers.'),
  post('2025-02-15', 'How to read a map again', ['Reading', 'Walks'], selin, 'A paper map shows you what you did not ask for.', 'A phone shows the way. A map shows the lake next to the way. We spent a weekend with a compass, two books about navigation and one argument.'),
  post('2025-01-11', 'Plans for a small garden', ['Gardens'], mira, 'Draw the paths first, then the chair, then the plants.', 'Most small gardens fail because there is nowhere to sit. Start with where the sun is at breakfast. Everything else follows from the chair.', 'paid'),
  post('2024-11-30', 'Coffee in the station hall', ['Coffee', 'Cities'], jonas, 'Seven minutes between trains is enough, if you know the kiosk.', 'The kiosk on platform nine roasts its own beans. There is one seat, and it is always free. Order before you look at the departures.'),
  post('2024-10-12', 'Leaf mould is free', ['Gardens'], mira, 'Two years of patience in a wire cage.', 'Collect wet leaves, pack them in a wire cage and forget them. After two winters they are dark, soft and smell of forest. No garden centre sells anything better.'),
  post('2024-08-24', 'Too many courgettes', ['Recipes', 'Gardens'], selin, 'Four dinners and a cake, before the neighbours stop opening the door.', 'Grate them, salt them and squeeze them. Fritters on Monday, pasta on Tuesday. The cake needs lemon, and nobody has to know.'),
  post('2024-07-06', 'Night walk', ['Walks'], jonas, 'Start at ten, without a torch, and wait for your eyes.', 'It takes twenty minutes until you see the path. Then you hear more than you see: an owl, the river, your own shoes. Go with somebody who does not talk much.', 'members'),
  post('2024-05-18', 'The park that nobody planned', ['Cities', 'Gardens'], selin, 'An old railway yard, thirty years of neglect and a petition.', 'Birches came first, then foxes, then people with dogs. When the city wanted to build, eleven thousand neighbours signed. It is now officially a garden, with one rule: no rules.'),
  post('2024-04-06', 'A water recipe for coffee', ['Coffee'], jonas, 'Your tap may be the reason it tastes flat.', 'Hard water hides the acidity, soft water makes it sharp. Mix bottled water with your own until it tastes round. We did, for a month, so you do not have to.'),
  post('2024-02-17', 'Three books on walking', ['Reading', 'Walks'], selin, 'A philosopher, a postman and a woman with a donkey.', 'All three say the same thing: go slower. The postman says it best. Read the one with the donkey first, it is the funniest.'),
  post('2024-01-20', 'Bread for beginners', ['Recipes'], mira, 'No machine, no starter, no excuses.', 'Flour, water, salt and very little yeast. Mix it before you go to bed and bake it after breakfast. The pot does the work of a baker\'s oven.'),
];
