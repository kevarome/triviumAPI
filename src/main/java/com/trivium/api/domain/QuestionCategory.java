package com.trivium.api.domain;

public enum QuestionCategory {
    GENERAL_KNOWLEDGE("General knowledge"),
    SCIENCE_NATURE("Science & nature"),
    GEOGRAPHY("Geography"),
    ARTS_CULTURE("Arts & culture"),
    HISTORY("History"),
    DEVOPS("DevOps");

    private final String label;

    QuestionCategory(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}
