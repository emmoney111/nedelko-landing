export type Vacancy = {
  id: string;
  title: string;
  location: string;
  salary: string;
  description: string;
  is_open: boolean;
};

export type VacancyDraft = Omit<Vacancy, 'id'>;

export const VACANCY_COLUMNS = 'id,title,location,salary,description,is_open';
export const VACANCIES_EMPTY = 'В данный момент открытых вакансий нет';
