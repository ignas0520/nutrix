-- Exercise library: richer metadata + a curated built-in gym library.
-- Idempotent: built-in rows are keyed by `slug`, so re-running (or running
-- on a database that already has the original 16 seed rows) never duplicates.

alter table public.exercise_library
  add column if not exists slug text,
  add column if not exists exercise_type text,
  add column if not exists instructions text check (char_length(instructions) <= 600),
  add column if not exists notes text check (char_length(notes) <= 400);

alter table public.exercise_library drop constraint if exists exercise_library_type_check;
alter table public.exercise_library
  add constraint exercise_library_type_check
  check (exercise_type is null or exercise_type in ('free_weight', 'machine', 'cable', 'bodyweight'));

-- Existing built-ins (from the old seed.sql) get the same slug convention as below.
update public.exercise_library
set slug = trim(both '-' from lower(regexp_replace(name_en, '[^a-zA-Z0-9]+', '-', 'g')))
where user_id is null and slug is null and name_en is not null;

-- Custom exercises: derive the type where it is unambiguous.
update public.exercise_library set exercise_type = 'bodyweight' where user_id is not null and exercise_type is null and is_bodyweight;

create unique index if not exists exercise_library_builtin_slug on public.exercise_library (slug) where user_id is null;
create index if not exists exercise_library_group on public.exercise_library (muscle_group);

insert into public.exercise_library (slug, name, name_en, muscle_group, equipment, exercise_type, is_bodyweight, instructions, notes)
select v.slug, v.name, v.name_en, v.muscle_group, v.equipment, v.exercise_type, v.exercise_type = 'bodyweight', v.instructions, v.notes
from (values
  -- ── Krūtinė ──
  ('bench-press', 'Spaudimas gulint', 'Bench press', 'chest', 'barbell', 'free_weight', 'Gulėdami ant suolo nuleiskite štangą iki krūtinės vidurio ir išspauskite aukštyn, mentes laikydami suglaustas.', 'Sunkiems priėjimams naudokite saugiklius arba paprašykite pagalbos.'),
  ('incline-bench-press', 'Spaudimas ant pasvirusio suolo', 'Incline bench press', 'chest', 'barbell', 'free_weight', 'Suolą pakelkite 30–45°, štangą nuleiskite iki viršutinės krūtinės dalies ir išspauskite.', null),
  ('decline-bench-press', 'Spaudimas ant nuožulnaus suolo galva žemyn', 'Decline bench press', 'chest', 'barbell', 'free_weight', 'Kojas užfiksavę, štangą nuleiskite iki apatinės krūtinės dalies ir išspauskite.', null),
  ('dumbbell-bench-press', 'Spaudimas gulint su hanteliais', 'Dumbbell bench press', 'chest', 'dumbbell', 'free_weight', 'Hantelius nuleiskite iki krūtinės lygio, alkūnes laikydami apie 45° nuo liemens, ir išspauskite aukštyn.', null),
  ('incline-dumbbell-press', 'Spaudimas su hanteliais ant pasvirusio suolo', 'Incline dumbbell press', 'chest', 'dumbbell', 'free_weight', 'Ant 30–45° suolo hantelius nuleiskite prie viršutinės krūtinės ir išspauskite.', null),
  ('chest-press-machine', 'Krūtinės spaudimas treniruokliu', 'Chest press machine', 'chest', 'machine', 'machine', 'Sėdynę nustatykite taip, kad rankenos būtų krūtinės vidurio aukštyje; spauskite pirmyn neužrakindami alkūnių.', null),
  ('pec-deck', 'Rankų suvedimas treniruokliu (Pec Deck)', 'Pec deck / chest fly machine', 'chest', 'machine', 'machine', 'Šiek tiek sulenktomis alkūnėmis suveskite rankenas priešais krūtinę ir lėtai grįžkite.', null),
  ('dumbbell-fly', 'Rankų skėtimas su hanteliais gulint', 'Dumbbell fly', 'chest', 'dumbbell', 'free_weight', 'Šiek tiek sulenktomis rankomis lankais nuleiskite hantelius į šonus ir suveskite virš krūtinės.', 'Nenusileiskite giliau, nei leidžia pečių judrumas.'),
  ('cable-crossover', 'Rankų suvedimas kabeliais', 'Cable crossover', 'chest', 'cable', 'cable', 'Stovėdami tarp kabelių, rankenas lanku suveskite priešais krūtinę.', null),
  ('push-up', 'Atsispaudimai', 'Push-up', 'chest', 'bodyweight', 'bodyweight', 'Kūną laikykite tiesų, nusileiskite, kol krūtinė beveik palies grindis, ir atsispauskite.', 'Lengvesnis variantas – atsispaudimai nuo suolo ar ant kelių.'),
  ('chest-dip', 'Atsispaudimai ant lygiagrečiųjų (krūtinė)', 'Chest dip', 'chest', 'bodyweight', 'bodyweight', 'Pasilenkę šiek tiek pirmyn, nusileiskite, kol pečiai bus alkūnių lygyje, ir pakilkite.', null),

  -- ── Nugara ──
  ('deadlift', 'Mirties trauka', 'Deadlift', 'back', 'barbell', 'free_weight', 'Nugarą laikykite neutralią, štangą kelkite arti kojų, tiesindami klubus ir kelius vienu metu.', 'Technika svarbiau už svorį.'),
  ('pull-up', 'Prisitraukimai', 'Pull-up', 'back', 'bodyweight', 'bodyweight', 'Laikydami skersinį kiek plačiau nei pečiai, prisitraukite, kol smakras pakils virš skersinio.', null),
  ('chin-up', 'Prisitraukimai atvirkštiniu suėmimu', 'Chin-up', 'back', 'bodyweight', 'bodyweight', 'Delnais į save prisitraukite, kol smakras pakils virš skersinio, ir lėtai nusileiskite.', null),
  ('assisted-pull-up', 'Prisitraukimai treniruokliu su pagalba', 'Assisted pull-up machine', 'back', 'machine', 'machine', 'Pasirinkite atsvarą ir prisitraukite kaip įprastai; kuo didesnė atsvara, tuo lengviau.', null),
  ('lat-pulldown', 'Trauka prie krūtinės', 'Lat pulldown', 'back', 'cable', 'cable', 'Rankeną traukite iki viršutinės krūtinės dalies, mentes nuleisdami žemyn; liemens nesiūbuokite.', null),
  ('close-grip-lat-pulldown', 'Trauka prie krūtinės siauru suėmimu', 'Close-grip lat pulldown', 'back', 'cable', 'cable', 'Siaura rankena traukite link krūtinės, alkūnes vesdami žemyn prie šonų.', null),
  ('seated-cable-row', 'Horizontali trauka sėdint', 'Seated cable row', 'back', 'cable', 'cable', 'Sėdėdami tiesia nugara traukite rankeną link pilvo ir suspauskite mentes.', null),
  ('chest-supported-row', 'Trauka atsirėmus krūtine', 'Chest-supported row', 'back', 'dumbbell', 'free_weight', 'Atsigulę krūtine ant pasvirusio suolo traukite hantelius link klubų ir suspauskite mentes.', 'Krūtinės atrama sumažina apkrovą juosmeniui.'),
  ('barbell-row', 'Štangos trauka pasilenkus', 'Barbell row', 'back', 'barbell', 'free_weight', 'Pasilenkę tiesia nugara traukite štangą link pilvo apačios ir lėtai nuleiskite.', null),
  ('one-arm-dumbbell-row', 'Hantelio trauka viena ranka', 'One-arm dumbbell row', 'back', 'dumbbell', 'free_weight', 'Atsirėmę ranka ir keliu į suolą, hantelį traukite link klubo.', null),
  ('t-bar-row', 'T formos grifo trauka', 'T-bar row', 'back', 'barbell', 'free_weight', 'Pasilenkę tiesia nugara traukite grifo galą link krūtinės.', null),
  ('machine-row', 'Trauka treniruokliu sėdint', 'Machine row', 'back', 'machine', 'machine', 'Atsirėmę krūtine į atramą traukite rankenas atgal ir suspauskite mentes.', null),
  ('straight-arm-pulldown', 'Trauka tiesiomis rankomis', 'Straight-arm pulldown', 'back', 'cable', 'cable', 'Beveik tiesiomis rankomis lanku traukite rankeną nuo akių lygio iki šlaunų.', null),
  ('back-extension', 'Nugaros tiesimas (hiperekstenzija)', 'Back extension', 'back', 'bodyweight', 'bodyweight', 'Ant hiperekstenzijos suolo nusilenkite ir pakilkite iki tiesios linijos, neperlenkdami juosmens.', null),
  ('dumbbell-shrug', 'Pečių kėlimas su hanteliais', 'Dumbbell shrug', 'back', 'dumbbell', 'free_weight', 'Laikydami hantelius šonuose, kelkite pečius link ausų ir lėtai nuleiskite.', null),

  -- ── Pečiai ──
  ('overhead-press', 'Spaudimas virš galvos', 'Overhead press', 'shoulders', 'barbell', 'free_weight', 'Stovėdami įtemptu liemeniu išspauskite štangą nuo raktikaulių virš galvos.', null),
  ('dumbbell-shoulder-press', 'Spaudimas su hanteliais virš galvos', 'Dumbbell shoulder press', 'shoulders', 'dumbbell', 'free_weight', 'Sėdėdami ar stovėdami hantelius nuo pečių lygio išspauskite virš galvos.', null),
  ('shoulder-press-machine', 'Pečių spaudimas treniruokliu', 'Shoulder press machine', 'shoulders', 'machine', 'machine', 'Sėdynę nustatykite taip, kad rankenos būtų pečių lygyje, ir spauskite aukštyn.', null),
  ('lateral-raise', 'Šoninis kėlimas', 'Lateral raise', 'shoulders', 'dumbbell', 'free_weight', 'Šiek tiek sulenktomis alkūnėmis kelkite hantelius į šonus iki pečių aukščio.', 'Lengvesnis svoris ir kontroliuojamas judesys veikia geriau nei siūbavimas.'),
  ('cable-lateral-raise', 'Šoninis kėlimas kabeliu', 'Cable lateral raise', 'shoulders', 'cable', 'cable', 'Stovėdami šonu į kabelį, kelkite rankeną į šoną iki pečių aukščio.', null),
  ('machine-lateral-raise', 'Šoninis kėlimas treniruokliu', 'Machine lateral raise', 'shoulders', 'machine', 'machine', 'Atsirėmę į atramas, alkūnėmis kelkite svirtis į šonus iki pečių aukščio.', null),
  ('front-raise', 'Rankų kėlimas priekyje', 'Front raise', 'shoulders', 'dumbbell', 'free_weight', 'Hantelius kelkite priešais save iki pečių aukščio ir lėtai nuleiskite.', null),
  ('reverse-pec-deck', 'Rankų skėtimas atgal treniruokliu', 'Reverse pec deck', 'shoulders', 'machine', 'machine', 'Sėdėdami veidu į treniruoklį, rankenas skėskite atgal iki pečių linijos.', null),
  ('face-pull', 'Trauka prie veido', 'Face pull', 'shoulders', 'cable', 'cable', 'Lyną traukite link veido, alkūnes laikydami aukštai ir rankas išsukdami į išorę.', null),
  ('rear-delt-fly', 'Rankų skėtimas pasilenkus su hanteliais', 'Bent-over rear delt fly', 'shoulders', 'dumbbell', 'free_weight', 'Pasilenkę tiesia nugara, hantelius skėskite į šonus iki pečių linijos.', null),

  -- ── Bicepsai ──
  ('biceps-curl', 'Bicepsų lenkimas', 'Biceps curl', 'biceps', 'dumbbell', 'free_weight', 'Alkūnes laikydami prie šonų, lenkite hantelius iki pečių ir lėtai nuleiskite.', null),
  ('barbell-curl', 'Bicepsų lenkimas su štanga', 'Barbell curl', 'biceps', 'barbell', 'free_weight', 'Alkūnes laikydami prie šonų, lenkite štangą iki krūtinės nesiūbuodami liemeniu.', null),
  ('ez-bar-curl', 'Bicepsų lenkimas su EZ grifu', 'EZ-bar curl', 'biceps', 'ez_bar', 'free_weight', 'Lenktu grifu atlikite lenkimą kaip su štanga; riešams patogiau.', null),
  ('hammer-curl', 'Plaktuko lenkimas', 'Hammer curl', 'biceps', 'dumbbell', 'free_weight', 'Delnais vienas į kitą lenkite hantelius iki pečių.', null),
  ('preacher-curl', 'Bicepsų lenkimas ant Skoto suolo', 'Preacher curl', 'biceps', 'ez_bar', 'free_weight', 'Atrėmę žastus į suolą, lenkite grifą aukštyn ir lėtai nuleiskite beveik iki galo.', null),
  ('machine-preacher-curl', 'Bicepsų lenkimas treniruokliu', 'Machine preacher curl', 'biceps', 'machine', 'machine', 'Atrėmę žastus į atramą, lenkite rankenas link pečių.', null),
  ('cable-curl', 'Bicepsų lenkimas kabeliu', 'Cable curl', 'biceps', 'cable', 'cable', 'Stovėdami prieš apatinį kabelį, lenkite rankeną alkūnes laikydami prie šonų.', null),
  ('incline-dumbbell-curl', 'Bicepsų lenkimas ant pasvirusio suolo', 'Incline dumbbell curl', 'biceps', 'dumbbell', 'free_weight', 'Atsilošę ant 45–60° suolo, rankas nuleiskite žemyn ir lenkite hantelius.', null),

  -- ── Tricepsai ──
  ('triceps-pushdown', 'Tricepsų tiesimas su lynu', 'Triceps pushdown', 'triceps', 'cable', 'cable', 'Alkūnes laikydami prie šonų, tieskite lyną žemyn ir galuose praskėskite.', null),
  ('straight-bar-pushdown', 'Tricepsų tiesimas su tiesia rankena', 'Straight-bar pushdown', 'triceps', 'cable', 'cable', 'Alkūnes laikydami prie šonų, tieskite rankeną žemyn iki šlaunų.', null),
  ('overhead-cable-triceps-extension', 'Tricepsų tiesimas už galvos kabeliu', 'Overhead cable triceps extension', 'triceps', 'cable', 'cable', 'Nusisukę nuo kabelio, tieskite lyną nuo pakaušio pirmyn ir aukštyn.', null),
  ('skull-crusher', 'Prancūziškas spaudimas gulint', 'Skull crusher', 'triceps', 'ez_bar', 'free_weight', 'Gulėdami nuleiskite grifą link kaktos lenkdami tik alkūnes ir ištieskite.', null),
  ('overhead-dumbbell-triceps-extension', 'Tricepsų tiesimas už galvos su hanteliu', 'Overhead dumbbell triceps extension', 'triceps', 'dumbbell', 'free_weight', 'Abiem rankomis laikydami hantelį už galvos, ištieskite rankas aukštyn.', null),
  ('close-grip-bench-press', 'Spaudimas gulint siauru suėmimu', 'Close-grip bench press', 'triceps', 'barbell', 'free_weight', 'Suėmę štangą pečių pločiu, nuleiskite ją alkūnes vesdami prie šonų ir išspauskite.', null),
  ('triceps-dip', 'Atsispaudimai ant lygiagrečiųjų (tricepsai)', 'Triceps dip', 'triceps', 'bodyweight', 'bodyweight', 'Liemenį laikydami tiesiai, nusileiskite lenkdami alkūnes ir pakilkite.', null),
  ('bench-dip', 'Atsispaudimai nuo suolo atgal', 'Bench dip', 'triceps', 'bodyweight', 'bodyweight', 'Rankomis atsirėmę į suolą už nugaros, nusileiskite ir pakilkite tiesindami alkūnes.', 'Jei skauda pečius, rinkitės tricepsų tiesimą kabeliu.'),
  ('triceps-dip-machine', 'Tricepsų spaudimas žemyn treniruokliu', 'Triceps dip machine', 'triceps', 'machine', 'machine', 'Sėdėdami spauskite rankenas žemyn, kol rankos išsities.', null),

  -- ── Kojos ──
  ('back-squat', 'Pritūpimai su štanga', 'Back squat', 'legs', 'barbell', 'free_weight', 'Štangą laikydami ant nugaros, tūpkite klubus vesdami atgal, kol šlaunys bus bent lygiagrečios grindims, ir atsistokite.', 'Keliai juda pėdų kryptimi; naudokite saugiklius.'),
  ('front-squat', 'Pritūpimai su štanga priekyje', 'Front squat', 'legs', 'barbell', 'free_weight', 'Štangą laikydami ant pečių priekio, tūpkite tiesiu liemeniu ir atsistokite.', null),
  ('goblet-squat', 'Pritūpimai su hanteliu prie krūtinės', 'Goblet squat', 'legs', 'dumbbell', 'free_weight', 'Hantelį laikydami prie krūtinės, tūpkite giliai tiesia nugara ir atsistokite.', null),
  ('smith-machine-squat', 'Pritūpimai Smito treniruoklyje', 'Smith machine squat', 'legs', 'smith_machine', 'machine', 'Grifas juda bėgiais: pėdas pastatykite šiek tiek priekyje ir tūpkite kontroliuodami.', null),
  ('leg-press', 'Kojų spaudimas', 'Leg press', 'legs', 'machine', 'machine', 'Pėdas pastatykite per pečių plotį ant platformos, nuleiskite ją lenkdami kelius ir išspauskite neužrakindami kelių.', 'Juosmuo turi likti prispaustas prie atlošo.'),
  ('hack-squat', 'Hack pritūpimai treniruokliu', 'Hack squat', 'legs', 'machine', 'machine', 'Atsirėmę nugara į atlošą, tūpkite kontroliuodami ir išspauskite kojomis.', null),
  ('leg-extension', 'Kojų tiesimas sėdint', 'Leg extension', 'legs', 'machine', 'machine', 'Sėdėdami tieskite kojas, kol keliai beveik išsities, ir lėtai nuleiskite.', null),
  ('lying-leg-curl', 'Kojų lenkimas gulint', 'Lying leg curl', 'legs', 'machine', 'machine', 'Gulėdami ant pilvo lenkite kojas link sėdmenų ir lėtai ištieskite.', null),
  ('seated-leg-curl', 'Kojų lenkimas sėdint', 'Seated leg curl', 'legs', 'machine', 'machine', 'Sėdėdami spauskite volą žemyn ir atgal lenkdami kelius.', null),
  ('romanian-deadlift', 'Rumuniška mirties trauka', 'Romanian deadlift', 'legs', 'barbell', 'free_weight', 'Šiek tiek sulenktais keliais, klubus veskite atgal ir nuleiskite štangą palei kojas, kol jausite užpakalinių šlaunų tempimą.', 'Nugara visada neutrali.'),
  ('dumbbell-romanian-deadlift', 'Rumuniška mirties trauka su hanteliais', 'Dumbbell Romanian deadlift', 'legs', 'dumbbell', 'free_weight', 'Kaip su štanga: klubus veskite atgal, hantelius nuleiskite palei kojas.', null),
  ('walking-lunge', 'Įtūpstai einant', 'Walking lunge', 'legs', 'dumbbell', 'free_weight', 'Žengdami pirmyn nusileiskite, kol galinis kelis beveik palies grindis, ir ženkite toliau.', null),
  ('bulgarian-split-squat', 'Bulgariški įtūpstai', 'Bulgarian split squat', 'legs', 'dumbbell', 'free_weight', 'Galinę pėdą pasidėję ant suolo, nusileiskite ant priekinės kojos ir pakilkite.', null),
  ('bodyweight-squat', 'Pritūpimai be svorio', 'Bodyweight squat', 'legs', 'bodyweight', 'bodyweight', 'Pėdos per pečių plotį, tūpkite klubus vesdami atgal ir atsistokite.', null),
  ('hip-adduction-machine', 'Kojų suvedimas treniruokliu', 'Hip adduction machine', 'legs', 'machine', 'machine', 'Sėdėdami suveskite kojas prieš pasipriešinimą ir lėtai praskėskite.', null),

  -- ── Sėdmenys ──
  ('hip-thrust', 'Klubų kėlimas su štanga', 'Barbell hip thrust', 'glutes', 'barbell', 'free_weight', 'Atrėmę mentes į suolą, štangą ant klubų kelkite aukštyn, kol liemuo ir šlaunys sudarys tiesią liniją.', 'Klubams apsaugoti naudokite minkštą įklotą.'),
  ('hip-thrust-machine', 'Klubų kėlimas treniruokliu', 'Hip thrust machine', 'glutes', 'machine', 'machine', 'Atsirėmę į atlošą, kelkite klubus prieš diržą ar atramą ir viršuje suspauskite sėdmenis.', null),
  ('glute-bridge', 'Sėdmenų tiltelis', 'Glute bridge', 'glutes', 'bodyweight', 'bodyweight', 'Gulėdami ant nugaros sulenktomis kojomis, kelkite klubus aukštyn ir lėtai nuleiskite.', null),
  ('cable-glute-kickback', 'Kojos atmetimas atgal kabeliu', 'Cable glute kickback', 'glutes', 'cable', 'cable', 'Prisisegę kabelį prie kulkšnies, tiesią koją atmeskite atgal neperlenkdami juosmens.', null),
  ('hip-abduction-machine', 'Kojų skėtimas treniruokliu', 'Hip abduction machine', 'glutes', 'machine', 'machine', 'Sėdėdami skėskite kojas į šonus prieš pasipriešinimą ir lėtai suveskite.', null),

  -- ── Blauzdos ──
  ('standing-calf-raise', 'Blauzdų kėlimas stovint', 'Standing calf raise', 'calves', 'machine', 'machine', 'Stovėdami ant laiptelio krašto, kilkite ant pirštų galiukų ir lėtai nusileiskite žemiau laiptelio.', null),
  ('seated-calf-raise', 'Blauzdų kėlimas sėdint', 'Seated calf raise', 'calves', 'machine', 'machine', 'Sėdėdami su atrama ant kelių, kelkite kulnus aukštyn ir lėtai nuleiskite.', null),
  ('leg-press-calf-raise', 'Blauzdų kėlimas kojų spaudimo treniruoklyje', 'Leg press calf raise', 'calves', 'machine', 'machine', 'Pirštų galiukais ant platformos krašto, spauskite platformą tiesdami pėdas.', null),
  ('dumbbell-calf-raise', 'Blauzdų kėlimas su hanteliais', 'Dumbbell calf raise', 'calves', 'dumbbell', 'free_weight', 'Laikydami hantelius šonuose, kilkite ant pirštų galiukų ir lėtai nusileiskite.', null),

  -- ── Pilvo presas ir korpusas ──
  ('plank', 'Lenta', 'Plank', 'core', 'bodyweight', 'bodyweight', 'Atsirėmę dilbiais ir pirštais, laikykite kūną tiesia linija, įtempę pilvą ir sėdmenis.', null),
  ('side-plank', 'Šoninė lenta', 'Side plank', 'core', 'bodyweight', 'bodyweight', 'Atsirėmę dilbiu šonu, laikykite klubus pakeltus ir kūną tiesią.', null),
  ('cable-crunch', 'Pilvo presas kabeliu klūpint', 'Cable crunch', 'core', 'cable', 'cable', 'Klūpėdami laikykite lyną prie galvos ir lenkite liemenį žemyn, judesį atlikdami pilvu, ne rankomis.', null),
  ('crunch', 'Pilvo preso lenkimai', 'Crunch', 'core', 'bodyweight', 'bodyweight', 'Gulėdami sulenktomis kojomis, kelkite pečius nuo grindų įtempdami pilvą.', null),
  ('hanging-leg-raise', 'Kojų kėlimas kabant', 'Hanging leg raise', 'core', 'bodyweight', 'bodyweight', 'Kabėdami ant skersinio, kelkite kojas aukštyn nesiūbuodami.', 'Lengvesnis variantas – kelių kėlimas.'),
  ('ab-crunch-machine', 'Pilvo preso treniruoklis', 'Ab crunch machine', 'core', 'machine', 'machine', 'Sėdėdami lenkite liemenį pirmyn prieš pasipriešinimą ir lėtai grįžkite.', null),
  ('russian-twist', 'Rusiškas pasisukimas', 'Russian twist', 'core', 'bodyweight', 'bodyweight', 'Sėdėdami atsilošę, sukite liemenį į šonus; sunkiau – su svoriu rankose.', null),
  ('ab-wheel-rollout', 'Pilvo ratukas', 'Ab wheel rollout', 'core', 'ab_wheel', 'bodyweight', 'Klūpėdami riedėkite ratuku pirmyn, kiek galite išlaikyti tiesią nugarą, ir grįžkite.', null),
  ('dead-bug', 'Vabalas (Dead Bug)', 'Dead bug', 'core', 'bodyweight', 'bodyweight', 'Gulėdami ant nugaros, lėtai tieskite priešingą ranką ir koją, juosmenį laikydami prispaustą.', null),
  ('pallof-press', 'Pallof spaudimas', 'Pallof press', 'core', 'cable', 'cable', 'Stovėdami šonu į kabelį, išspauskite rankeną priešais krūtinę ir neleiskite liemeniui pasisukti.', null),

  -- ── Visas kūnas ──
  ('kettlebell-swing', 'Svarsčio mostai', 'Kettlebell swing', 'full_body', 'kettlebell', 'free_weight', 'Klubų judesiu išmeskite svarstį iki krūtinės aukščio, nugarą laikydami tiesią.', null)
) as v(slug, name, name_en, muscle_group, equipment, exercise_type, instructions, notes)
on conflict (slug) where user_id is null do update set
  name = excluded.name,
  name_en = excluded.name_en,
  muscle_group = excluded.muscle_group,
  equipment = excluded.equipment,
  exercise_type = excluded.exercise_type,
  is_bodyweight = excluded.is_bodyweight,
  instructions = excluded.instructions,
  notes = excluded.notes,
  updated_at = now();

-- Old seed rows whose English name differed from the curated slug ("Push-up" etc.
-- match; anything left over keeps working, it just has no type yet).
update public.exercise_library set exercise_type = case when is_bodyweight then 'bodyweight' else 'free_weight' end
where user_id is null and exercise_type is null;
