import Foundation

enum SampleData {
    static let courses: [Course] = [
        Course(code: "CS201", name: "Data Structures", credits: 4, colorHex: "#3366CC"),
        Course(code: "MA202", name: "Linear Algebra", credits: 3, colorHex: "#CC6633"),
        Course(code: "PH101", name: "Physics I", credits: 4, colorHex: "#339966"),
    ]

    static let assignments: [Assignment] = [
        Assignment(title: "Linked list lab", courseCode: "CS201", daysLeft: 0, priority: .high, notes: "Implement insert and reverse."),
        Assignment(title: "Matrix worksheet", courseCode: "MA202", daysLeft: 2, priority: .medium),
        Assignment(title: "Lab report: pendulum", courseCode: "PH101", daysLeft: 5, priority: .low),
        Assignment(title: "Heap quiz prep", courseCode: "CS201", daysLeft: 1, priority: .medium),
        Assignment(title: "Eigenvalues reading", courseCode: "MA202", daysLeft: 7, priority: .low, isDone: true),
    ]

    static let grades: [Grade] = [
        Grade(courseCode: "CS201", score: 46, outOf: 50),
        Grade(courseCode: "MA202", score: 34, outOf: 50),
        Grade(courseCode: "PH101", score: 41, outOf: 50),
    ]
}
