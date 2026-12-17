package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import org.springframework.core.io.ClassPathResource;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.stream.Stream;

import static com.trivium.api.domain.QuestionCategory.ARTS_CULTURE;
import static com.trivium.api.domain.QuestionCategory.DEVOPS;
import static com.trivium.api.domain.QuestionCategory.ISA;
import static com.trivium.api.domain.QuestionCategory.ISA_SECURITY;
import static com.trivium.api.domain.QuestionCategory.OS;
import static com.trivium.api.domain.QuestionCategory.OS_LECTURES;
import static com.trivium.api.domain.QuestionCategory.GENERAL_KNOWLEDGE;
import static com.trivium.api.domain.QuestionCategory.GEOGRAPHY;
import static com.trivium.api.domain.QuestionCategory.HISTORY;
import static com.trivium.api.domain.QuestionCategory.SCIENCE_NATURE;

final class StarterQuestionBank {
    // Keep the original prompts and choices intact so older databases can be identified.
    static final List<StarterQuestion> ORIGINAL = List.of(
            new StarterQuestion(ARTS_CULTURE, "Which instrument gives an orchestra its tuning A?", "Oboe",
                    "The oboe's clear, penetrating tone gives the ensemble an easy pitch to hear and match.",
                    "Viola", "Flute", "French horn"),
            new StarterQuestion(GEOGRAPHY, "Which sea lies between Greece and Turkey?", "Aegean",
                    "The Aegean is the part of the Mediterranean between mainland Greece and western Turkey.",
                    "Baltic", "Adriatic", "Caspian"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "A knight starts on an empty chessboard. How does it move?", "In an L shape",
                    "A knight moves two squares along one axis and one square along the other.",
                    "Along a diagonal", "One square forward", "In a straight line"),
            new StarterQuestion(SCIENCE_NATURE, "Which planet has the shortest day?", "Jupiter",
                    "Jupiter spins on its axis in about 9.9 hours, faster than any other planet.",
                    "Mercury", "Earth", "Mars"),
            new StarterQuestion(ARTS_CULTURE, "Which artist painted The Starry Night?", "Vincent van Gogh",
                    "Van Gogh painted it in 1889, inspired by the view from his room in Saint-Rémy, France.",
                    "Claude Monet", "Georgia O'Keeffe", "Henri Matisse"),
            new StarterQuestion(SCIENCE_NATURE, "In photography, which opening controls how much light passes through a lens?",
                    "Aperture", "A wider aperture lets more light reach the sensor during an exposure.",
                    "Viewfinder", "Sensor", "Tripod socket"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "What is the smallest prime number?", "2",
                    "Two has exactly two positive divisors, 1 and 2. The number 1 has only one.",
                    "0", "1", "3"),
            new StarterQuestion(HISTORY, "Which metal gives the Statue of Liberty its green patina?", "Copper",
                    "The statue's outer copper skin reacted with the air over time and developed a green patina.",
                    "Iron", "Gold", "Nickel"),
            new StarterQuestion(ARTS_CULTURE, "Who wrote the novel Frankenstein?", "Mary Shelley",
                    "Mary Shelley first published Frankenstein anonymously in 1818.",
                    "Jane Austen", "Emily Brontë", "Bram Stoker"),
            new StarterQuestion(GEOGRAPHY, "What is the largest ocean on Earth?", "Pacific",
                    "The Pacific stretches from Asia and Australia to the Americas and covers about a third of Earth's surface.",
                    "Atlantic", "Indian", "Arctic"),
            new StarterQuestion(ARTS_CULTURE, "Which language gives us the musical instruction crescendo?", "Italian",
                    "Crescendo comes from the Italian verb crescere, meaning to grow. In music it means to get gradually louder.",
                    "French", "Latin", "Greek"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "A regular hexagon has how many lines of symmetry?", "6",
                    "Three lines join opposite vertices. Three more pass through the midpoints of opposite sides.",
                    "3", "8", "12"));

    private static final List<StarterQuestion> FIRST_EXPANSION = List.of(
            new StarterQuestion(GENERAL_KNOWLEDGE, "What number does the Roman numeral XL represent?", "40",
                    "X before L means subtract 10 from 50.", "60", "90", "110"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "How many cards are in a standard deck without jokers?", "52",
                    "There are four suits, each with thirteen cards.", "48", "50", "54"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "What is a polygon with eight sides called?", "Octagon",
                    "The prefix octa- means eight, as in an eight-sided stop sign.", "Hexagon", "Heptagon", "Nonagon"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "How many millilitres are in 2.5 litres?", "2,500",
                    "A litre contains 1,000 millilitres, so multiply 2.5 by 1,000.", "25", "250", "25,000"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "Which word reads the same forward and backward?", "Level",
                    "A palindrome has the same sequence of letters in either direction.", "Lever", "Letter", "Later"),
            new StarterQuestion(GENERAL_KNOWLEDGE, "Which date exists only in a Gregorian leap year?", "February 29",
                    "The Gregorian calendar adds one day to February in a leap year.",
                    "February 28", "March 1", "December 31"),
            new StarterQuestion(SCIENCE_NATURE, "Which gas do plants take in for photosynthesis?", "Carbon dioxide",
                    "Plants use carbon dioxide, water, and light energy to produce sugars.",
                    "Helium", "Argon", "Neon"),
            new StarterQuestion(SCIENCE_NATURE, "What is the chemical symbol for gold?", "Au",
                    "Au comes from aurum, the Latin name for gold.", "Ag", "Fe", "Pb"),
            new StarterQuestion(SCIENCE_NATURE, "How many chambers are in the human heart?", "4",
                    "The heart has two upper chambers called atria and two lower chambers called ventricles.",
                    "2", "3", "6"),
            new StarterQuestion(SCIENCE_NATURE, "What is the largest living animal by mass?", "Blue whale",
                    "A blue whale can weigh well over 100 metric tonnes.",
                    "African elephant", "Whale shark", "Giraffe"),
            new StarterQuestion(SCIENCE_NATURE, "Which unit measures electrical resistance?", "Ohm",
                    "A resistance of one ohm allows one ampere of current at one volt.",
                    "Volt", "Watt", "Ampere"),
            new StarterQuestion(SCIENCE_NATURE, "Marble usually forms when which rock is changed by heat and pressure?", "Limestone",
                    "During metamorphism, calcite in limestone recrystallizes to form marble.",
                    "Sandstone", "Basalt", "Slate"),
            new StarterQuestion(GEOGRAPHY, "What is the capital of New Zealand?", "Wellington",
                    "New Zealand moved its seat of government from Auckland to Wellington in 1865.",
                    "Auckland", "Christchurch", "Queenstown"),
            new StarterQuestion(GEOGRAPHY, "Which river flows through both Vienna and Budapest?", "Danube",
                    "The Danube passes through both capitals on its way to the Black Sea.",
                    "Rhine", "Seine", "Thames"),
            new StarterQuestion(GEOGRAPHY, "Which country entirely surrounds Lesotho?", "South Africa",
                    "Lesotho is landlocked and shares its entire border with South Africa.",
                    "Namibia", "Botswana", "Mozambique"),
            new StarterQuestion(GEOGRAPHY, "In which country is Mount Kilimanjaro?", "Tanzania",
                    "Africa's highest mountain rises in northeastern Tanzania, near the Kenyan border.",
                    "Kenya", "Uganda", "Ethiopia"),
            new StarterQuestion(GEOGRAPHY, "What is the capital of Canada?", "Ottawa",
                    "Ottawa is in Ontario on the south bank of the Ottawa River, across from Gatineau, Quebec.",
                    "Toronto", "Montreal", "Vancouver"),
            new StarterQuestion(GEOGRAPHY, "Which mountain range runs along western South America?", "Andes",
                    "The Andes follow the western side of the continent from the Caribbean to its southern tip.",
                    "Alps", "Rockies", "Himalayas"),
            new StarterQuestion(ARTS_CULTURE, "Who composed The Four Seasons?", "Antonio Vivaldi",
                    "Each of Vivaldi's four violin concertos depicts a different season.",
                    "Johann Sebastian Bach", "George Frideric Handel", "Joseph Haydn"),
            new StarterQuestion(ARTS_CULTURE, "Who composed the opera The Magic Flute?", "Wolfgang Amadeus Mozart",
                    "Mozart's opera includes the Queen of the Night's famously high aria.",
                    "Giuseppe Verdi", "Giacomo Puccini", "Richard Wagner"),
            new StarterQuestion(ARTS_CULTURE, "Who wrote the play Hamlet?", "William Shakespeare",
                    "Shakespeare's tragedy follows a Danish prince trying to avenge his father.",
                    "Christopher Marlowe", "Oscar Wilde", "Jane Austen"),
            new StarterQuestion(ARTS_CULTURE, "Who created the woodblock print The Great Wave off Kanagawa?", "Katsushika Hokusai",
                    "Hokusai made the print as part of a series of views of Mount Fuji, visible beyond the wave.",
                    "Utagawa Hiroshige", "Claude Monet", "Vincent van Gogh"),
            new StarterQuestion(ARTS_CULTURE, "Which instrument belongs to the brass family?", "Trumpet",
                    "Trumpet players produce sound by vibrating their lips into the mouthpiece.",
                    "Oboe", "Violin", "Flute"),
            new StarterQuestion(ARTS_CULTURE, "Which Beethoven symphony ends with Ode to Joy?", "Ninth",
                    "Beethoven set part of Friedrich Schiller's poem in the finale of his Ninth Symphony.",
                    "Third", "Fifth", "Sixth"),
            new StarterQuestion(HISTORY, "In which year did the Berlin Wall fall?", "1989",
                    "Border crossings opened on November 9, 1989, after East Germany announced new travel rules.",
                    "1961", "1979", "1999"),
            new StarterQuestion(HISTORY, "Who was the first person to walk on the Moon?", "Neil Armstrong",
                    "Armstrong stepped onto the lunar surface during Apollo 11 in July 1969.",
                    "Buzz Aldrin", "Michael Collins", "Yuri Gagarin"),
            new StarterQuestion(HISTORY, "Who developed a movable-type printing press in fifteenth-century Europe?",
                    "Johannes Gutenberg", "Gutenberg used reusable metal type to print books including the Gutenberg Bible.",
                    "Galileo Galilei", "Leonardo da Vinci", "Isaac Newton"),
            new StarterQuestion(HISTORY, "Where were the ancient Olympic Games held?", "Olympia",
                    "Athletes competed at Olympia in ancient Greece during a festival honoring Zeus.",
                    "Delphi", "Athens", "Sparta"),
            new StarterQuestion(HISTORY, "Which writing system did the Rosetta Stone help scholars decipher?",
                    "Egyptian hieroglyphs", "The same decree appears in hieroglyphs, Demotic, and Greek.",
                    "Linear B", "Maya glyphs", "Ogham"),
            new StarterQuestion(HISTORY, "Which English king sealed Magna Carta in 1215?", "John",
                    "Rebel barons forced King John to seal the agreement at Runnymede.",
                    "Henry II", "Richard I", "Edward I"));

    private static final List<QuestionCategory> COURSE_CATEGORIES = List.of(ISA, ISA_SECURITY, OS, OS_LECTURES);
    static final List<StarterQuestion> COURSE_QUESTIONS = COURSE_CATEGORIES.stream()
            .flatMap(category -> readCategory(category).stream()).toList();

    static final List<StarterQuestion> EXPANSION = Stream.concat(
            FIRST_EXPANSION.stream(),
            Arrays.stream(QuestionCategory.values()).filter(category -> !COURSE_CATEGORIES.contains(category))
                    .flatMap(category -> readCategory(category).stream())).toList();
    static final List<StarterQuestion> ALL = Stream.of(ORIGINAL, EXPANSION, COURSE_QUESTIONS)
            .flatMap(List::stream).toList();

    private static List<StarterQuestion> readCategory(QuestionCategory category) {
        String path = "starter-questions/" + category.name() + ".tsv";
        var resource = new ClassPathResource(path);
        var questions = new ArrayList<StarterQuestion>();
        try (var reader = new BufferedReader(new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8))) {
            int lineNumber = 0;
            String line;
            while ((line = reader.readLine()) != null) {
                lineNumber++;
                if (line.isBlank() || line.startsWith("#")) {
                    continue;
                }
                String[] fields = line.split("\\t", -1);
                try {
                    questions.add(parseQuestion(category, fields));
                } catch (IllegalArgumentException exception) {
                    throw new IllegalStateException("Invalid starter question at " + path + ":" + lineNumber,
                            exception);
                }
            }
        } catch (IOException exception) {
            throw new UncheckedIOException("Could not read starter questions from " + path, exception);
        }
        return questions;
    }

    private static StarterQuestion parseQuestion(QuestionCategory category, String[] fields) {
        if (Arrays.stream(fields).anyMatch(String::isBlank)) {
            throw new IllegalArgumentException("Question fields cannot be blank");
        }
        boolean hasSourceQuiz = category == ISA || category == OS || category == OS_LECTURES;
        boolean indexed = category == DEVOPS || hasSourceQuiz;
        if (!indexed && fields.length == 6) {
            return new StarterQuestion(category, fields[0], fields[1], fields[5], fields[2], fields[3], fields[4]);
        }
        int firstChoice = category == OS ? 5 : 4;
        if (indexed && fields.length >= firstChoice + 2 && fields.length <= firstChoice + 10) {
            return parseIndexedQuestion(category, fields, firstChoice);
        }
        throw new IllegalArgumentException("Unexpected number of fields");
    }

    private static StarterQuestion parseIndexedQuestion(QuestionCategory category, String[] fields, int firstChoice) {
        // The first column identifies the source PDF and question. Correct positions are 1-based.
        var correctPositions = new HashSet<Integer>();
        for (String number : fields[1].split(",", -1)) {
            int position = Integer.parseInt(number);
            if (position < 1 || position > fields.length - firstChoice || !correctPositions.add(position)) {
                throw new IllegalArgumentException("Invalid correct-choice position in " + fields[0]);
            }
        }
        var correct = new ArrayList<String>();
        var distractors = new ArrayList<String>();
        for (int index = firstChoice; index < fields.length; index++) {
            (correctPositions.contains(index - firstChoice + 1) ? correct : distractors).add(fields[index]);
        }
        Integer sourceQuizNumber = category != DEVOPS
                ? Integer.valueOf(fields[0].split("\\.", 2)[0]) : null;
        return new StarterQuestion(category, fields[2], List.copyOf(correct), fields[3], List.copyOf(distractors),
                sourceQuizNumber, category == OS ? fields[4] : null);
    }

    private StarterQuestionBank() {
    }
}
