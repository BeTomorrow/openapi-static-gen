export class TaxonomyDto<T> {
  constructor(
    public id: number,
    public title: string,
    public data?: T,
  ) {}
}
