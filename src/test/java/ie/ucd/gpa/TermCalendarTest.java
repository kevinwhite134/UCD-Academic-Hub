package ie.ucd.gpa;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

final class TermCalendarTest {
    private static final LocalDate TERM_START = LocalDate.of(2026, 9, 7);

    @Test
    void providesSixteenWeeksWithoutDeadlines() {
        TermCalendar term = new TermCalendar(TERM_START, new AcademicHubState());

        assertEquals(1, term.firstWeek());
        assertEquals(16, term.lastWeek());
    }

    @Test
    void usesActualDatesForTasksAssignmentsAndFinals() {
        AcademicHubState state = new AcademicHubState();
        LocalDate earlyExam = LocalDate.of(2026, 12, 10);
        LocalDate lateExam = earlyExam.plusDays(1);
        LocalDate laterAssignment = TERM_START.plusWeeks(18);
        LocalDate beforeTerm = TERM_START.minusDays(1);
        state.assessments().addAll(List.of(
                AssessmentEntry.create("module", "Exam", 45, null, false, lateExam, "", "", true, null),
                AssessmentEntry.create("module", "Exam", 35, 70.0, true, earlyExam, "", "", true, null),
                AssessmentEntry.create("module", "Assignment", 20, null, false, laterAssignment, "", ""),
                AssessmentEntry.create("module", "Undated exam", 0, null, false, null, "", "", true, null)
        ));
        state.tasks().add(AcademicTask.create("module", "Prep", "", "Normal", beforeTerm, false, "", "", 0));

        TermCalendar term = new TermCalendar(TERM_START, state);
        List<DeadlineItem> exams = term.deadlinesIn(14);

        assertEquals(0, term.firstWeek());
        assertEquals(19, term.lastWeek());
        assertEquals(List.of(earlyExam, lateExam), exams.stream().map(DeadlineItem::dueDate).toList());
        assertEquals(List.of(35.0, 45.0), exams.stream().map(DeadlineItem::weight).toList());
        assertTrue(exams.getFirst().completed());
        assertEquals("Prep", term.deadlinesIn(0).getFirst().title());
        assertEquals("Assignment", term.deadlinesIn(19).getFirst().title());
        assertTrue(term.deadlinesIn(15).isEmpty());
    }
}
