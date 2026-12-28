# Database schema

Classroom uses PostgreSQL on Neon. The diagram shows all application and Better Auth tables, with keys and selected columns. See the [Drizzle definitions](../src/db/schema/) for column defaults, data types, and indexes, and the [SQL migrations](../drizzle/) for deployment history.

```mermaid
erDiagram
    DEPARTMENTS ||..o{ SUBJECTS : offers
    DEPARTMENTS |o..o{ USER : groups
    SUBJECTS ||..o{ CLASSES : defines
    USER ||..o{ CLASSES : teaches
    USER ||..o{ ENROLLMENTS : joins
    CLASSES ||..o{ ENROLLMENTS : contains
    USER ||..o{ SESSION : holds
    USER ||..o{ ACCOUNT : owns

    DEPARTMENTS {
        integer id PK
        varchar code UK
        varchar name
        varchar description
    }
    SUBJECTS {
        integer id PK
        integer department_id FK
        varchar code UK
        varchar name
        varchar description
    }
    CLASSES {
        integer id PK
        integer subject_id FK
        text teacher_id FK
        text invite_code UK
        varchar name
        integer capacity
        class_status status
        jsonb schedules
    }
    ENROLLMENTS {
        integer id PK
        integer class_id FK
        text student_id FK
        timestamp created_at
    }
    USER {
        text id PK
        text email UK
        text name
        role role
        integer department_id FK "Optional"
    }
    SESSION {
        text id PK
        text user_id FK
        text token UK
        timestamp expires_at
    }
    ACCOUNT {
        text id PK
        text user_id FK
        text provider_id
        text account_id
    }
    VERIFICATION {
        text id PK
        text identifier
        text value
        timestamp expires_at
    }
    ACTIVITY {
        integer id PK
        text resource
        text record_id
        text action
        text label
        timestamp created_at
    }
```

- Each subject belongs to one department. Each class references one subject and one teacher. Users may optionally belong to a department.
- The `enrollments` table connects students to classes. The database enforces a unique `(student_id, class_id)` pair. The API enforces student and teacher roles and checks capacity during enrollment.
- Classroom foreign keys restrict deletion while records have dependencies. The `account` and `session` rows cascade when a user is deleted, and `(provider_id, account_id)` is unique in `account`.
- `activity` records changes using resource names and record IDs. It has no foreign keys, so entries can survive record deletion. `verification` stores Better Auth verification records independently.
- `role` is `student`, `teacher`, or `admin`. `class_status` is `active`, `inactive`, or `archived`. Schedules are stored as JSON arrays. Legacy enrollments may have an unknown creation date, so they are absent from date-based enrollment trends.
