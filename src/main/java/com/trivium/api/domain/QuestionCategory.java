package com.trivium.api.domain;

public enum QuestionCategory {
    GENERAL_KNOWLEDGE("General knowledge"),
    SCIENCE_NATURE("Science & nature"),
    GEOGRAPHY("Geography"),
    ARTS_CULTURE("Arts & culture"),
    HISTORY("History"),
    DEVOPS("DevOps"),
    ISA("ISA"),
    ISA_SECURITY("ISA - Security"),
    OS("OS"),
    OS_LECTURES("OS Lectures");

    private final String label;

    QuestionCategory(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}
