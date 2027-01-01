import { Outlet, redirect, useLoaderData } from "react-router";
import type { Params, RouteObject } from "react-router";
import { useLocale } from "use-intl";
import {
  AccountingProjectScreen,
  accountingProjectLoader,
  AccountingScreen,
  accountingLoader,
  CategoryStatementScreen,
  categoryStatementLoader,
  CategoryStatementSkeleton,
  AccountingProjectSkeleton,
  AccountingSkeleton,
} from "@/features/accounting";
import { AuditLogScreen, auditLogLoader, AuditLogSkeleton } from "@/features/audit";
import { LoginScreen } from "@/features/auth";
import {
  CashProjectScreen,
  cashProjectLoader,
  CashScreen,
  cashLoader,
  CashProjectSkeleton,
  CashSkeleton,
  ParkStatementScreen,
  parkStatementLoader,
  ParkStatementSkeleton,
  ParkCashScreen,
  parkCashLoader,
  ParkCashSkeleton,
} from "@/features/cash";
import { DashboardScreen, dashboardLoader, DashboardSkeleton } from "@/features/dashboard";
import {
  DailyCashProjectScreen,
  DailyCashScreen,
  dailyCashLoader,
  dailyCashProjectLoader,
  DailyCashProjectSkeleton,
  DailyCashSkeleton,
} from "@/features/dailyCash";
import {
  RefiningBoxProjectScreen,
  RefiningBoxScreen,
  refiningBoxLoader,
  refiningBoxProjectLoader,
  RefiningBoxProjectSkeleton,
  RefiningBoxSkeleton,
} from "@/features/refiningBox";
import {
  CustomerScreen,
  customerLoader,
  CustomerStatementScreen,
  customerStatementLoader,
  CustomerStatementSkeleton,
  CustomersProjectScreen,
  customersProjectLoader,
  CustomersScreen,
  customersLoader,
  CustomerSkeleton,
  CustomersProjectSkeleton,
  CustomersSkeleton,
} from "@/features/customers";
import {
  EmployeeScreen,
  employeeLoader,
  EmployeesProjectScreen,
  employeesProjectLoader,
  EmployeesScreen,
  employeesLoader,
  EmployeeSkeleton,
  EmployeesSkeleton,
  EmployeesProjectSkeleton,
} from "@/features/employees";
import {
  InventoryProjectScreen,
  inventoryProjectLoader,
  InventoryScreen,
  inventoryLoader,
  ResourceScreen,
  resourceLoader,
  InventorySkeleton,
  InventoryProjectSkeleton,
  ResourceSkeleton,
} from "@/features/inventory";
import {
  MachineDetailScreen,
  machineLoader,
  MillingProjectScreen,
  millingProjectLoader,
  MillingScreen,
  millingLoader,
  MachineSkeleton,
  MillingProjectSkeleton,
  MillingSkeleton,
} from "@/features/milling";
import {
  RefiningProjectScreen,
  refiningProjectLoader,
  RefiningScreen,
  refiningLoader,
  RefiningProjectSkeleton,
  RefiningSkeleton,
} from "@/features/refining";
import {
  GrinderFormScreen,
  grinderFormLoader,
  LanguageScreen,
  ProfileScreen,
  profileLoader,
  ProjectFormScreen,
  projectFormLoader,
  projectLoader,
  ProjectSettingsScreen,
  ProjectsScreen,
  projectsLoader,
  ReportSchedulesScreen,
  reportSchedulesLoader,
  SettingsHomeScreen,
  ProjectsSkeleton,
  ProjectSettingsSkeleton,
  ProjectFormSkeleton,
  GrinderFormSkeleton,
  ReportSchedulesSkeleton,
  SettingsHomeSkeleton,
  ProfileSkeleton,
  LanguageSkeleton,
} from "@/features/settings";
import {
  NewSettlementScreen,
  newSettlementLoader,
  SettlementProjectScreen,
  settlementProjectLoader,
  SettlementScreen,
  settlementLoader,
  SettlementsScreen,
  settlementsLoader,
  NewSettlementSkeleton,
  SettlementProjectSkeleton,
  SettlementSkeleton,
  SettlementsSkeleton,
} from "@/features/settlements";
import { AppShell } from "@/features/shell";
import {
  NewShipmentScreen,
  newShipmentLoader,
  ProjectStorageScreen,
  projectShipmentsLoader,
  projectStorageLoader,
  ShipmentHistoryScreen,
  ShipmentsScreen,
  shipmentLoader,
  ShipmentScreen,
  shipmentsLoader,
  NewShipmentSkeleton,
  ShipmentSkeleton,
  ShipmentsSkeleton,
  ProjectStorageSkeleton,
  ShipmentHistorySkeleton,
} from "@/features/shipments";
import {
  SupplierScreen,
  supplierLoader,
  SupplierStatementScreen,
  supplierStatementLoader,
  SupplierStatementSkeleton,
  SuppliersProjectScreen,
  suppliersProjectLoader,
  SuppliersScreen,
  suppliersLoader,
  SupplierSkeleton,
  SuppliersProjectSkeleton,
  SuppliersSkeleton,
} from "@/features/suppliers";
import {
  RolesScreen,
  rolesLoader,
  UsersScreen,
  usersLoader,
  UsersSkeleton,
  RolesSkeleton,
} from "@/features/users";
import {
  VehicleScreen,
  vehicleLoader,
  VehicleSkeleton,
  VehiclesScreen,
  vehiclesLoader,
  VehiclesSkeleton,
} from "@/features/vehicles";
import {
  MineScreen,
  mineLoader,
  MineSkeleton,
  MinesScreen,
  minesLoader,
  MinesSkeleton,
} from "@/features/mines";
import { defaultLocale, isLocale } from "@/i18n/locales";
import type { Locale } from "@/i18n/locales";
import { localizedHref, pathnameWithoutLocale, Redirect, usePathname } from "@/i18n/navigation";
import { accessFromApi, canOpen, homeHref } from "@/lib/access";
import { AccessContext } from "@/lib/accessContext";
import { apiClient, tryLoad } from "@/lib/api/client";
import { getProjects } from "@/lib/projectsApi";
import { isUnreachableStatus } from "@/lib/api/connection";
import { hasSession } from "@/lib/api/session";
import { displayName } from "@/lib/profile";
import { DASHBOARD_HREF, LOGIN_HREF, PARK_CASH_HREF } from "@/lib/routes";
import { LocaleLayout } from "./LocaleLayout";
import { LoadingPage, useNextPathname, FirstLoad, PageError } from "./PageStates";

function localeOf(params: Params): Locale {
  return isLocale(params.locale) ? params.locale : defaultLocale;
}

function redirectSignedIn({ params }: { params: Params }) {
  return hasSession(new Date()) ? redirect(localizedHref(localeOf(params), DASHBOARD_HREF)) : null;
}

async function loadSignedInUser({ params, request }: { params: Params; request: Request }) {
  const toLogin = redirect(localizedHref(localeOf(params), LOGIN_HREF));
  if (!hasSession(new Date())) {
    return toLogin;
  }

  const { data, response } = await apiClient.GET("/api/v1/auth/me/");

  if (isUnreachableStatus(response.status)) {
    throw new Response(null, { status: response.status });
  }

  if (data === undefined) {
    return toLogin;
  }

  const access = accessFromApi(data);

  if (!canOpen(access, pathnameWithoutLocale(new URL(request.url).pathname))) {
    return redirect(localizedHref(localeOf(params), homeHref(access)));
  }

  // The park cash is in the menu only once a project has unloading parks.
  const projects = canOpen(access, PARK_CASH_HREF) ? await tryLoad(getProjects) : undefined;

  return {
    access,
    hasParks: projects?.ok === true && projects.data.some((project) => project.hasUnloadingParks),
    userName: displayName(data),
    roleName: data.role?.name ?? "",
    projectScoped: data.role?.is_project_scoped ?? false,
  };
}

function SignedInLayout() {
  const { access, userName, roleName, projectScoped, hasParks } =
    useLoaderData<typeof loadSignedInUser>();
  const locale = useLocale();
  const pathname = usePathname();
  const nextPathname = useNextPathname();

  if (!canOpen(access, pathname)) {
    return <Redirect locale={locale} href={homeHref(access)} />;
  }

  return (
    <AccessContext value={access}>
      <AppShell access={access} hasParks={hasParks} userName={userName} roleName={roleName}>
        {nextPathname === undefined ? (
          <Outlet />
        ) : (
          <LoadingPage
            routes={sectionRoutes}
            pathname={nextPathname}
            projectScoped={projectScoped}
          />
        )}
      </AppShell>
    </AccessContext>
  );
}

const sectionRoutes: RouteObject[] = [
  {
    path: "dashboard",
    loader: dashboardLoader,
    element: <DashboardScreen />,
    handle: <DashboardSkeleton />,
  },
  {
    path: "customers",
    loader: customersLoader,
    element: <CustomersScreen />,
    handle: <CustomersSkeleton />,
  },
  {
    path: "customers/projects/:project",
    loader: customersProjectLoader,
    element: <CustomersProjectScreen />,
    handle: <CustomersProjectSkeleton />,
  },
  {
    path: "customers/:customer",
    loader: customerLoader,
    element: <CustomerScreen />,
    handle: <CustomerSkeleton />,
  },
  {
    path: "customers/:customer/statement",
    loader: customerStatementLoader,
    element: <CustomerStatementScreen />,
    handle: <CustomerStatementSkeleton />,
  },
  {
    path: "settlements",
    loader: settlementsLoader,
    element: <SettlementsScreen />,
    handle: <SettlementsSkeleton />,
  },
  {
    path: "settlements/new",
    loader: newSettlementLoader,
    element: <NewSettlementScreen />,
    handle: <NewSettlementSkeleton />,
  },
  {
    path: "settlements/projects/:project",
    loader: settlementProjectLoader,
    element: <SettlementProjectScreen />,
    handle: <SettlementProjectSkeleton />,
  },
  {
    path: "settlements/:settlement",
    loader: settlementLoader,
    element: <SettlementScreen />,
    handle: <SettlementSkeleton />,
  },
  { path: "users", loader: usersLoader, element: <UsersScreen />, handle: <UsersSkeleton /> },
  { path: "users/roles", loader: rolesLoader, element: <RolesScreen />, handle: <RolesSkeleton /> },
  {
    path: "shipments",
    loader: shipmentsLoader,
    element: <ShipmentsScreen />,
    handle: <ShipmentsSkeleton />,
  },
  {
    path: "shipments/new",
    loader: newShipmentLoader,
    element: <NewShipmentScreen />,
    handle: <NewShipmentSkeleton />,
  },
  {
    path: "shipments/:shipment",
    loader: shipmentLoader,
    element: <ShipmentScreen />,
    handle: <ShipmentSkeleton />,
  },
  {
    path: "shipments/projects/:project",
    loader: projectStorageLoader,
    element: <ProjectStorageScreen />,
    handle: <ProjectStorageSkeleton />,
  },
  {
    path: "shipments/projects/:project/history",
    loader: projectShipmentsLoader,
    element: <ShipmentHistoryScreen />,
    handle: <ShipmentHistorySkeleton />,
  },
  {
    path: "milling",
    loader: millingLoader,
    element: <MillingScreen />,
    handle: <MillingSkeleton />,
  },
  {
    path: "milling/projects/:project",
    loader: millingProjectLoader,
    element: <MillingProjectScreen />,
    handle: <MillingProjectSkeleton />,
  },
  {
    path: "milling/projects/:project/machines/:machine",
    loader: machineLoader,
    element: <MachineDetailScreen />,
    handle: <MachineSkeleton />,
  },
  {
    path: "refining",
    loader: refiningLoader,
    element: <RefiningScreen />,
    handle: <RefiningSkeleton />,
  },
  {
    path: "refining/projects/:project",
    loader: refiningProjectLoader,
    element: <RefiningProjectScreen />,
    handle: <RefiningProjectSkeleton />,
  },
  {
    path: "inventory",
    loader: inventoryLoader,
    element: <InventoryScreen />,
    handle: <InventorySkeleton />,
  },
  {
    path: "inventory/projects/:project",
    loader: inventoryProjectLoader,
    element: <InventoryProjectScreen />,
    handle: <InventoryProjectSkeleton />,
  },
  {
    path: "inventory/resources/:resource",
    loader: resourceLoader,
    element: <ResourceScreen />,
    handle: <ResourceSkeleton />,
  },
  {
    path: "employees",
    loader: employeesLoader,
    element: <EmployeesScreen />,
    handle: <EmployeesSkeleton />,
  },
  {
    path: "employees/projects/:project",
    loader: employeesProjectLoader,
    element: <EmployeesProjectScreen />,
    handle: <EmployeesProjectSkeleton />,
  },
  {
    path: "employees/:employee",
    loader: employeeLoader,
    element: <EmployeeScreen />,
    handle: <EmployeeSkeleton />,
  },
  {
    path: "suppliers",
    loader: suppliersLoader,
    element: <SuppliersScreen />,
    handle: <SuppliersSkeleton />,
  },
  {
    path: "suppliers/projects/:project",
    loader: suppliersProjectLoader,
    element: <SuppliersProjectScreen />,
    handle: <SuppliersProjectSkeleton />,
  },
  {
    path: "suppliers/:supplier",
    loader: supplierLoader,
    element: <SupplierScreen />,
    handle: <SupplierSkeleton />,
  },
  {
    path: "suppliers/:supplier/statement",
    loader: supplierStatementLoader,
    element: <SupplierStatementScreen />,
    handle: <SupplierStatementSkeleton />,
  },
  {
    path: "audit-log",
    loader: auditLogLoader,
    element: <AuditLogScreen />,
    handle: <AuditLogSkeleton />,
  },
  {
    path: "accounting",
    loader: accountingLoader,
    element: <AccountingScreen />,
    handle: <AccountingSkeleton />,
  },
  {
    path: "accounting/projects/:project",
    loader: accountingProjectLoader,
    element: <AccountingProjectScreen />,
    handle: <AccountingProjectSkeleton />,
  },
  {
    path: "accounting/projects/:project/category-statement",
    loader: categoryStatementLoader,
    element: <CategoryStatementScreen />,
    handle: <CategoryStatementSkeleton />,
  },
  { path: "cash", loader: cashLoader, element: <CashScreen />, handle: <CashSkeleton /> },
  {
    path: "cash/projects/:project",
    loader: cashProjectLoader,
    element: <CashProjectScreen />,
    handle: <CashProjectSkeleton />,
  },
  {
    path: "park-cash",
    loader: parkCashLoader,
    element: <ParkCashScreen />,
    handle: <ParkCashSkeleton />,
  },
  {
    path: "park-cash/projects/:project",
    loader: parkStatementLoader,
    element: <ParkStatementScreen />,
    handle: <ParkStatementSkeleton />,
  },
  {
    path: "vehicles",
    loader: vehiclesLoader,
    element: <VehiclesScreen />,
    handle: <VehiclesSkeleton />,
  },
  {
    path: "vehicles/:vehicle",
    loader: vehicleLoader,
    element: <VehicleScreen />,
    handle: <VehicleSkeleton />,
  },
  { path: "mines", loader: minesLoader, element: <MinesScreen />, handle: <MinesSkeleton /> },
  {
    path: "mines/:mine",
    loader: mineLoader,
    element: <MineScreen />,
    handle: <MineSkeleton />,
  },
  {
    path: "daily-cash",
    loader: dailyCashLoader,
    element: <DailyCashScreen />,
    handle: <DailyCashSkeleton />,
  },
  {
    path: "daily-cash/projects/:project",
    loader: dailyCashProjectLoader,
    element: <DailyCashProjectScreen />,
    handle: <DailyCashProjectSkeleton />,
  },
  {
    path: "refining-box",
    loader: refiningBoxLoader,
    element: <RefiningBoxScreen />,
    handle: <RefiningBoxSkeleton />,
  },
  {
    path: "refining-box/projects/:project",
    loader: refiningBoxProjectLoader,
    element: <RefiningBoxProjectScreen />,
    handle: <RefiningBoxProjectSkeleton />,
  },
  { path: "settings", element: <SettingsHomeScreen />, handle: <SettingsHomeSkeleton /> },
  {
    path: "settings/profile",
    loader: profileLoader,
    element: <ProfileScreen />,
    handle: <ProfileSkeleton />,
  },
  { path: "settings/language", element: <LanguageScreen />, handle: <LanguageSkeleton /> },
  {
    path: "settings/projects",
    loader: projectsLoader,
    element: <ProjectsScreen />,
    handle: <ProjectsSkeleton />,
  },
  {
    path: "settings/reports",
    loader: reportSchedulesLoader,
    element: <ReportSchedulesScreen />,
    handle: <ReportSchedulesSkeleton />,
  },
  {
    path: "settings/projects/new",
    loader: projectFormLoader,
    element: <ProjectFormScreen />,
    handle: <ProjectFormSkeleton />,
  },
  {
    path: "settings/projects/:project",
    loader: projectLoader,
    element: <ProjectSettingsScreen />,
    handle: <ProjectSettingsSkeleton />,
  },
  {
    path: "settings/projects/:project/edit",
    loader: projectFormLoader,
    element: <ProjectFormScreen />,
    handle: <ProjectFormSkeleton />,
  },
  {
    path: "settings/projects/:project/machines/new",
    loader: grinderFormLoader,
    element: <GrinderFormScreen />,
    handle: <GrinderFormSkeleton />,
  },
  {
    path: "settings/projects/:project/machines/:machine",
    loader: grinderFormLoader,
    element: <GrinderFormScreen />,
    handle: <GrinderFormSkeleton />,
  },
];

export const routes: RouteObject[] = [
  { path: "/", element: <Redirect locale={defaultLocale} href={LOGIN_HREF} /> },
  {
    path: "/:locale",
    middleware: [
      ({ params }) => {
        document.documentElement.lang = localeOf(params);
      },
    ],
    element: <LocaleLayout />,
    children: [
      {
        index: true,
        loader: ({ params }) => redirect(localizedHref(localeOf(params), LOGIN_HREF)),
      },
      { path: "login", loader: redirectSignedIn, element: <LoginScreen /> },
      {
        loader: loadSignedInUser,
        shouldRevalidate: () => false,
        element: <SignedInLayout />,
        hydrateFallbackElement: <FirstLoad routes={sectionRoutes} />,
        errorElement: <PageError />,
        children: [{ errorElement: <PageError />, children: sectionRoutes }],
      },
    ],
  },
];
