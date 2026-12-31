using AiNative.Application.Abstractions;
using AiNative.Application.Access;
using AiNative.Application.Crm;
using AiNative.Application.Modules;
using AiNative.Domain.Erp;

namespace AiNative.Application.Erp;

public static class ErpFeatures
{
    public const string View = "erp.view";
    public const string Sales = "erp.sales";
    public const string Purchase = "erp.purchase";
    public const string Inventory = "erp.inventory";
}

public static class ErpEventKeys
{
    public const string SalesOrderConfirmed = "erp.sales_order_confirmed";
    public const string SalesOrderShipped = "erp.sales_order_shipped";
    public const string PurchaseOrderReceived = "erp.purchase_order_received";
    public const string SalesOrderReturned = "erp.sales_order_returned";
    public const string PurchaseOrderReturned = "erp.purchase_order_returned";
    public const string StockLow = "erp.stock_low";
}

/// <summary>
/// 进销存：产品、仓库库存、销售订单与采购订单。客户和供应商直接使用客户管理里的客户，所以依赖客户管理模块。
/// </summary>
internal sealed class ErpModule : IPlatformModule
{
    public const string ModuleKey = "erp";

    public string Key => ModuleKey;

    public string Name => L("modules.erp");

    public string Description => L("hints.moduleErp");

    public bool IsCore => false;

    public bool EnabledByDefault => true;

    public IReadOnlyList<string> DependsOn { get; } = [CrmModule.ModuleKey];

    public IReadOnlyList<FeatureDefinition> Features =>
    [
        new(ErpFeatures.View, L("permissions.erpView"), ModuleKey),
        new(ErpFeatures.Sales, L("permissions.erpSales"), ModuleKey),
        new(ErpFeatures.Purchase, L("permissions.erpPurchase"), ModuleKey),
        new(ErpFeatures.Inventory, L("permissions.erpInventory"), ModuleKey),
    ];

    public IReadOnlyList<PlatformEventDefinition> Events =>
    [
        new(
            ErpEventKeys.SalesOrderConfirmed,
            L("events.saleConfirmed"),
            ModuleKey,
            ErpFeatures.View,
            L("events.saleConfirmedHint")),
        new(
            ErpEventKeys.SalesOrderShipped,
            L("events.saleShipped"),
            ModuleKey,
            ErpFeatures.View,
            L("events.saleShippedHint")),
        new(
            ErpEventKeys.PurchaseOrderReceived,
            L("events.purchaseReceived"),
            ModuleKey,
            ErpFeatures.View,
            L("events.purchaseReceivedHint")),
        new(
            ErpEventKeys.SalesOrderReturned,
            L("titles.erpCustomerReturn"),
            ModuleKey,
            ErpFeatures.View,
            L("events.customerReturnHint")),
        new(
            ErpEventKeys.PurchaseOrderReturned,
            L("titles.erpSupplierReturn"),
            ModuleKey,
            ErpFeatures.View,
            L("events.supplierReturnHint")),
        new(
            ErpEventKeys.StockLow,
            L("events.lowStock"),
            ModuleKey,
            ErpFeatures.View,
            L("events.lowStockHint")),
    ];
}

/// <summary>
/// 进销存推送给客户端的实体变化类型。
/// </summary>
public static class ErpRealtime
{
    public const string Product = "erp_product";
    public const string Warehouse = "erp_warehouse";
    public const string Stock = "erp_stock";
    public const string SalesOrder = "erp_sales_order";
    public const string PurchaseOrder = "erp_purchase_order";
    public const string Document = "erp_stock_document";
}

/// <summary>
/// 新空间自带一个默认仓库，开箱即可录入库存。
/// </summary>
internal sealed class ErpTenantInitializer(IAppDbContext db) : ITenantInitializer
{
    public static string DefaultWarehouseName => L("seed.warehouse");

    public Task InitializeAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        db.ErpWarehouses.Add(new ErpWarehouse { TenantId = tenantId, Name = DefaultWarehouseName, IsDefault = true });
        return Task.CompletedTask;
    }
}
