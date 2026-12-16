
const express = require('express');
const { graphqlHTTP } = require('express-graphql');
const { buildSchema } = require('graphql');

const app = express();

// Student data
let students = [
    { id: 1, name: "Aviral", branch: "CSE-DS", age: 19 },
    { id: 2, name: "Rahul", branch: "CSE", age: 20 },
    { id: 3, name: "Aman", branch: "IT", age: 19 }
];

// Schema
const schema = buildSchema(`
    type Student {
        id: Int
        name: String
        branch: String
        age: Int
    }

    type Query {
        getStudents: [Student]
        getStudent(id: Int!): Student
    }

    type Mutation {
        addStudent(name: String!, branch: String!, age: Int!): Student
        updateStudent(id: Int!, name: String, branch: String, age: Int): Student
        deleteStudent(id: Int!): Student
    }
`);

// Resolvers
const root = {

    // READ ALL
    getStudents: () => students,

    // READ ONE
    getStudent: ({ id }) => {
        return students.find(s => s.id === id);
    },

    // CREATE
    addStudent: ({ name, branch, age }) => {
        const newStudent = {
            id: students.length
                ? Math.max(...students.map(s => s.id)) + 1
                : 1,
            name,
            branch,
            age
        };

        students.push(newStudent);
        return newStudent;
    },

    // UPDATE
    updateStudent: ({ id, name, branch, age }) => {
        const student = students.find(s => s.id === id);

        if (!student) return null;

        if (name !== undefined) student.name = name;
        if (branch !== undefined) student.branch = branch;
        if (age !== undefined) student.age = age;

        return student;
    },

    // DELETE
    deleteStudent: ({ id }) => {
        const index = students.findIndex(s => s.id === id);

        if (index === -1) return null;

        return students.splice(index, 1)[0];
    }
};

// GraphQL API
app.use('/graphql', graphqlHTTP({
    schema: schema,
    rootValue: root,
    graphiql: true
}));

app.listen(3000, () => {
    console.log("Server running on port 3000");
});
