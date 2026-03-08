# BlueOcean Backend

NestJS + MongoDB backend implementing `Category`, `SubCategory`, and `Course`.

## Features

- CRUD APIs for all three modules
- Pagination, sorting, filtering, and search on list endpoints
- Soft delete using `isDeleted`
- Validation rules:
  - `SubCategory` must belong to an existing `Category`
  - `Course` can link multiple categories and subcategories
  - Every selected subcategory on a course must belong to one of the selected categories
- Category aggregation endpoint for subcategory counts
- Global DTO validation and unified error responses
- MongoDB transactions for course write operations
- Swagger UI for interactive API documentation and testing

## Setup

1. Install Node.js 20+.
2. Copy `.env.example` to `.env`.
3. Install dependencies with `npm install`.
4. Start the API with `npm run start:dev`.

MongoDB transactions require a replica set deployment. For local development, use MongoDB as a single-node replica set.

## API Base URL

`/api`

## Swagger

Swagger UI is available at `/docs`.

## Endpoints

- `POST /api/categories`
- `GET /api/categories`
- `GET /api/categories/:id`
- `PATCH /api/categories/:id`
- `DELETE /api/categories/:id`
- `GET /api/categories/stats/sub-category-counts`

- `POST /api/sub-categories`
- `GET /api/sub-categories`
- `GET /api/sub-categories/:id`
- `PATCH /api/sub-categories/:id`
- `DELETE /api/sub-categories/:id`

- `POST /api/courses`
- `GET /api/courses`
- `GET /api/courses/:id`
- `PATCH /api/courses/:id`
- `DELETE /api/courses/:id`

## Query Params

List endpoints support:

- `page`
- `limit`
- `sortBy`
- `sortOrder=asc|desc`
- `search`
- `isDeleted`

Additional filters:

- `GET /api/sub-categories?category=<categoryId>`
- `GET /api/courses?categoryIds=<id1,id2>&subCategoryIds=<id3,id4>`
