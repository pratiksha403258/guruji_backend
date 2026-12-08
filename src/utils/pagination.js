export const getPagination = (query) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
};

export const paged = (items, total, { page, limit }) => ({
  items,
  page,
  limit,
  total,
  total_pages: Math.ceil(total / limit) || 1,
});
