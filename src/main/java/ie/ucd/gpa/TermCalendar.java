package ie.ucd.gpa;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

final class TermCalendar {
    private static final int DEFAULT_WEEKS = 16;

    private final LocalDate start;
    private final Map<Integer, List<DeadlineItem>> deadlinesByWeek;

    TermCalendar(LocalDate start, AcademicHubState state) {
        this.start = start;
        deadlinesByWeek = AcademicCalculations.allDeadlines(state, true).stream()
                .filter(item -> item.dueDate() != null)
                .sorted(Comparator.comparing(DeadlineItem::dueDate).thenComparing(DeadlineItem::title))
                .collect(Collectors.groupingBy(item -> weekOf(item.dueDate())));
    }

    int firstWeek() {
        return Math.min(1, deadlinesByWeek.keySet().stream().mapToInt(Integer::intValue).min().orElse(1));
    }

    int lastWeek() {
        return Math.max(DEFAULT_WEEKS,
                deadlinesByWeek.keySet().stream().mapToInt(Integer::intValue).max().orElse(1));
    }

    int weekOf(LocalDate date) {
        return (int) Math.floorDiv(ChronoUnit.DAYS.between(start, date), 7) + 1;
    }

    LocalDate startOfWeek(int week) {
        return start.plusWeeks(week - 1L);
    }

    List<DeadlineItem> deadlinesIn(int week) {
        return deadlinesByWeek.getOrDefault(week, List.of());
    }
}
