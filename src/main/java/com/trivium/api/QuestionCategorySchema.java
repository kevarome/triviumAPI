package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.stream.Collectors;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class QuestionCategorySchema implements ApplicationRunner {
    private final JdbcTemplate database;

    QuestionCategorySchema(JdbcTemplate database) {
        this.database = database;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        // Hibernate creates the H2 enum on new databases but leaves its values alone on upgrade.
        var existing = database.queryForList("""
                select enum_values.value_name
                from information_schema.enum_values enum_values
                join information_schema.columns columns
                  on columns.table_schema = enum_values.object_schema
                 and columns.table_name = enum_values.object_name
                 and columns.dtd_identifier = enum_values.enum_identifier
                where columns.table_schema = current_schema()
                  and columns.table_name = 'QUESTIONS'
                  and columns.column_name = 'CATEGORY'
                  and enum_values.object_type = 'TABLE'
                """, String.class);
        var names = Arrays.stream(QuestionCategory.values()).map(Enum::name).sorted().toList();
        if (!existing.isEmpty() && !existing.containsAll(names)) {
            String values = names.stream().map(name -> "'" + name + "'").collect(Collectors.joining(", "));
            database.execute("alter table questions alter column category set data type enum (" + values + ")");
        }
    }
}
