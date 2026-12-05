package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static com.trivium.api.domain.QuestionCategory.ARTS_CULTURE;
import static com.trivium.api.domain.QuestionCategory.GENERAL_KNOWLEDGE;
import static com.trivium.api.domain.QuestionCategory.GEOGRAPHY;
import static com.trivium.api.domain.QuestionCategory.HISTORY;
import static com.trivium.api.domain.QuestionCategory.SCIENCE_NATURE;

/** Dedicated questions are assigned to a date before any player starts the challenge. */
final class DailyQuestionDeck {
    private static final List<Card> GENERAL = List.of(
            new Card("How many faces does a triangular prism have?", "5",
                    "It has two triangular ends and three faces connecting their sides.", "4", "6", "8"),
            new Card("How much time passes from 18:45 to 21:15 on the same day?", "2 hours 30 minutes",
                    "The time from 18:45 to 20:45 is two hours. Another 30 minutes brings you to 21:15.",
                    "1 hour 30 minutes", "2 hours 15 minutes", "3 hours 30 minutes"),
            new Card("How many dots are on all six faces of a standard six-sided die?", "21",
                    "The faces show one through six dots. Three pairs, each summing to seven, give 21.",
                    "18", "24", "36"),
            new Card("A price falls from $80 to $60. What is the percentage decrease?", "25%",
                    "The $20 decrease is one quarter of the original $80 price.", "20%", "30%", "33⅓%"),
            new Card("Which SI prefix denotes one million?", "Mega",
                    "Mega multiplies a unit by 1,000,000, so one megawatt equals one million watts.",
                    "Kilo", "Giga", "Milli"),
            new Card("What do you call a word formed by rearranging the letters of another word?", "Anagram",
                    "Anagrams use the same letters in a different order, as in listen and silent.",
                    "Acronym", "Antonym", "Homophone"));

    private static final List<Card> SCIENCE = List.of(
            new Card("Where is most of the DNA stored in a living human skin cell?", "Nucleus",
                    "The cell's chromosomes are in the nucleus. Its mitochondria contain a much smaller set of DNA.",
                    "Mitochondria", "Cell membrane", "Ribosomes"),
            new Card("Which planet has an axis so tilted that it appears to spin on its side?", "Uranus",
                    "Uranus has an axial tilt of about 98 degrees, putting its equator nearly at right angles to its orbit.",
                    "Mars", "Jupiter", "Neptune"),
            new Card("Which term describes a gas changing directly into a solid?", "Deposition",
                    "Frost can form by deposition when water vapour becomes ice without passing through a liquid stage.",
                    "Sublimation", "Condensation", "Evaporation"),
            new Card("Which structures absorb most of the water taken up by a typical land plant?", "Roots",
                    "Tiny root hairs increase the area that roots have in contact with water in the soil.",
                    "Stems", "Leaves", "Flower petals"),
            new Card("Which blood component helps form the first plug at an injured blood vessel?", "Platelets",
                    "Platelets stick at the damaged site and to each other, helping slow the bleeding.",
                    "Red blood cells", "Antibodies", "Lymphocytes"),
            new Card("Which effect makes an approaching car horn sound higher in pitch?", "Doppler effect",
                    "An approaching source sends successive wave crests closer together at your position, raising the frequency you hear.",
                    "Refraction", "Resonance", "Echo"),
            new Card("What kind of animal is an axolotl?", "Salamander",
                    "Axolotls are aquatic salamanders that typically retain their feathery external gills into adulthood.",
                    "Tree frog", "Lungfish", "Mudskipper"));

    private static final List<Card> PLACES = List.of(
            new Card("Which city sits on both sides of the Bosporus?", "Istanbul",
                    "The strait divides the city's European and Asian sides and connects the Black Sea to the Sea of Marmara.",
                    "Athens", "İzmir", "Thessaloniki"),
            new Card("Which European capital stands near the mouth of the Tagus River?", "Lisbon",
                    "The Tagus runs from Spain through Portugal and reaches the Atlantic at Lisbon.",
                    "Madrid", "Rome", "Paris"),
            new Card("Which country is home to both Marrakesh and Fez?", "Morocco",
                    "Marrakesh and Fez are historic cities in Morocco. Rabat is the country's capital.",
                    "Tunisia", "Egypt", "Algeria"),
            new Card("Which island country is separated from southern India by the Palk Strait?", "Sri Lanka",
                    "The strait lies between India's Tamil Nadu coast and the northern part of Sri Lanka.",
                    "Maldives", "Mauritius", "Indonesia"),
            new Card("Which is the world's largest island when Australia is classified as a continent?", "Greenland",
                    "Greenland covers more than two million square kilometres, making it larger than New Guinea and Borneo.",
                    "New Guinea", "Borneo", "Madagascar"),
            new Card("In which country is the city of Cusco?", "Peru",
                    "Cusco sits in the Peruvian Andes and was the capital of the Inca Empire.",
                    "Bolivia", "Ecuador", "Chile"),
            new Card("Which sea lies between northeastern Africa and the Arabian Peninsula?", "Red Sea",
                    "The Red Sea has African shores to the west and the Arabian Peninsula to the east.",
                    "Arabian Sea", "Caspian Sea", "Black Sea"),
            new Card("What is the capital of Kenya?", "Nairobi",
                    "Nairobi is the seat of Kenya's national government. Mombasa is a port on the Indian Ocean.",
                    "Mombasa", "Kampala", "Dodoma"));

    private static final List<Card> ARTS = List.of(
            new Card("Who painted Girl with a Pearl Earring?", "Johannes Vermeer",
                    "Vermeer painted the imagined figure around 1665. The work is held by the Mauritshuis in The Hague.",
                    "Rembrandt van Rijn", "Frans Hals", "Jan Steen"),
            new Card("Who wrote Pride and Prejudice?", "Jane Austen",
                    "Austen's novel follows Elizabeth Bennet as she reassesses her first impressions of Mr Darcy.",
                    "Charlotte Brontë", "Mary Shelley", "George Eliot"),
            new Card("Who composed the music for the ballet Swan Lake?", "Pyotr Ilyich Tchaikovsky",
                    "Tchaikovsky also wrote the scores for The Sleeping Beauty and The Nutcracker.",
                    "Igor Stravinsky", "Sergei Prokofiev", "Nikolai Rimsky-Korsakov"),
            new Card("Which printmaking technique pushes ink through mesh with areas blocked by a stencil?", "Screen printing",
                    "Only the open areas of the mesh let ink through. Those areas become the printed image.",
                    "Woodcut", "Etching", "Lithography"),
            new Card("What do you call a picture made by arranging small pieces of stone or glass?", "Mosaic",
                    "The individual pieces in a mosaic are often called tesserae.",
                    "Fresco", "Engraving", "Watercolour"),
            new Card("In Homer's Odyssey, who has himself tied to the mast to hear the Sirens?", "Odysseus",
                    "His crew plugs their ears with wax, while the ropes let him hear the song without steering toward it.",
                    "Achilles", "Hector", "Paris"),
            new Card("Which musical marking tells a performer to play softly?", "Piano",
                    "Composers usually write piano as p in a score. The marking f stands for forte, or loud.",
                    "Forte", "Accelerando", "Staccato"));

    private static final List<Card> PAST = List.of(
            new Card("Which empire built Machu Picchu in the fifteenth century?", "Inca Empire",
                    "The Inca builders integrated stone terraces and buildings into a steep ridge in the Andes.",
                    "Aztec Empire", "Spanish Empire", "Maya city-states"),
            new Card("Which ship carried Charles Darwin on his five-year surveying voyage?", "HMS Beagle",
                    "Darwin studied geology and collected specimens during the voyage from 1831 to 1836.",
                    "HMS Endeavour", "HMS Challenger", "HMS Discovery"),
            new Card("Who was the first woman to receive a Nobel Prize?", "Marie Curie",
                    "Curie shared the 1903 Nobel Prize in Physics for research on radiation and won the Chemistry prize in 1911.",
                    "Dorothy Hodgkin", "Lise Meitner", "Irène Joliot-Curie"),
            new Card("In which year did the Suez Canal officially open?", "1869",
                    "The canal opened a shorter sea route between Europe and Asia by linking the Mediterranean and the Red Sea.",
                    "1815", "1848", "1914"),
            new Card("Which Roman dynasty began construction of the Colosseum?", "Flavian dynasty",
                    "Vespasian began the project and his son Titus inaugurated the amphitheatre.",
                    "Julio-Claudian dynasty", "Nerva-Antonine dynasty", "Severan dynasty"),
            new Card("Which people developed one of the earliest forms of cuneiform in southern Mesopotamia?", "Sumerians",
                    "Early scribes used signs pressed into clay to track goods and record transactions.",
                    "Phoenicians", "Etruscans", "Minoans"),
            new Card("What was the first artificial satellite placed in orbit around Earth?", "Sputnik 1",
                    "The Soviet Union launched Sputnik 1 in 1957. Its radio signal could be heard from the ground.",
                    "Explorer 1", "Vanguard 1", "Luna 1"));

    private DailyQuestionDeck() {
    }

    static List<Question> forDate(LocalDate date) {
        long day = date.toEpochDay();
        // Unequal rotation lengths keep the full lineup from repeating every week.
        return List.of(
                pick(GENERAL, GENERAL_KNOWLEDGE, day),
                pick(SCIENCE, SCIENCE_NATURE, day + 1),
                pick(PLACES, GEOGRAPHY, day + 2),
                pick(ARTS, ARTS_CULTURE, day + 3),
                pick(PAST, HISTORY, day + 4));
    }

    private static Question pick(List<Card> rotation, QuestionCategory category, long day) {
        Card card = rotation.get(Math.floorMod(day, rotation.size()));
        Question question = Question.daily(card.prompt(), card.explanation(), category);
        List<String> choices = new ArrayList<>(List.of(card.distractors()));
        choices.add(card.correct());
        // Shuffle before persistence so the lowest choice ID doesn't give away the answer.
        Collections.shuffle(choices);
        for (String choice : choices) {
            question.addChoice(choice, choice.equals(card.correct()));
        }
        return question;
    }

    private record Card(String prompt, String correct, String explanation, String... distractors) {
    }
}
