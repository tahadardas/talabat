import { invokeApi } from "../lib/api";

export class AppDataProvider {
  public isClientMode(): boolean {
    return false;
  }

  public getConnectionStatus(): "DISCONNECTED" {
    return "DISCONNECTED";
  }

  public async refreshConnection(): Promise<void> {}

  public getLanClient(): null {
    return null;
  }

  public async invoke<TOutput, TInput = unknown>(
    channel: string,
    token?: string,
    data?: TInput,
    requestId?: string
  ): Promise<TOutput> {
    return invokeApi<TOutput, TInput>(channel, token, data, requestId);
  }

  public listCustomers(token?: string) {
    return this.invoke("customers.list", token);
  }
  public createCustomer(token: string, data: unknown) {
    return this.invoke("customers.create", token, data);
  }
  public updateCustomer(token: string, id: string, values: unknown) {
    return this.invoke("customers.update", token, { id, values });
  }
  public deleteCustomer(token: string, id: string, reason: string) {
    return this.invoke("customers.delete", token, { id, reason });
  }
  public listProjects(token?: string) {
    return this.invoke("projects.list", token);
  }
  public createProject(token: string, data: unknown) {
    return this.invoke("projects.create", token, data);
  }
  public updateProject(token: string, id: string, values: unknown) {
    return this.invoke("projects.update", token, { id, values });
  }
  public deleteProject(token: string, id: string, reason: string) {
    return this.invoke("projects.delete", token, { id, reason });
  }
  public listVehicles(token?: string) {
    return this.invoke("vehicles.list", token);
  }
  public createVehicle(token: string, data: unknown) {
    return this.invoke("vehicles.create", token, data);
  }
  public updateVehicle(token: string, id: string, values: unknown) {
    return this.invoke("vehicles.update", token, { id, values });
  }
  public deleteVehicle(token: string, id: string, reason: string) {
    return this.invoke("vehicles.delete", token, { id, reason });
  }
  public listDrivers(token?: string) {
    return this.invoke("drivers.list", token);
  }
  public createDriver(token: string, data: unknown) {
    return this.invoke("drivers.create", token, data);
  }
  public updateDriver(token: string, id: string, values: unknown) {
    return this.invoke("drivers.update", token, { id, values });
  }
  public deleteDriver(token: string, id: string, reason: string) {
    return this.invoke("drivers.delete", token, { id, reason });
  }
  public listOrders(token: string, filters: unknown) {
    return this.invoke("orders.list", token, filters);
  }
  public createOrder(token: string, data: unknown) {
    return this.invoke("orders.create", token, data);
  }
  public updateOrder(token: string, id: string, values: unknown) {
    return this.invoke("orders.update", token, { id, values });
  }
  public postOrder(token: string, id: string) {
    return this.invoke("orders.post", token, id);
  }
  public unpostOrder(token: string, id: string, reason: string) {
    return this.invoke("orders.unpost", token, { id, reason });
  }
  public createTicket(token: string, data: unknown) {
    return this.invoke("tickets.create", token, data);
  }
  public updateTicket(token: string, id: string, values: unknown) {
    return this.invoke("tickets.update", token, { id, values });
  }
  public cancelTicket(token: string, id: string) {
    return this.invoke("tickets.cancel", token, id);
  }
  public listReports(token: string, channel: string, filters: unknown) {
    return this.invoke(channel, token, filters);
  }
}

export const appDataProvider = new AppDataProvider();
