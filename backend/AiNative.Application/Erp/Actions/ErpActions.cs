using System.ComponentModel;
using AiNative.Application.Abstractions;
using AiNative.Application.Actions;
using AiNative.Application.Common;
using AiNative.Contracts.Erp;
using AiNative.Domain.Erp;
using Microsoft.EntityFrameworkCore;

namespace AiNative.Application.Erp.Actions;

public sealed class SearchErpProductsInput
{
    [Explained("params.productSearch")]
    public string? Query { get; init; }

    [Explained("params.productCategory")]
    public string? Category { get; init; }

    [Explained("params.lowStockOnly")]
    public bool LowStockOnly { get; init; }

    [Explained("params.limit20")]
    public int Limit { get; init; } = 20;
}

internal sealed class SearchErpProductsAction(IRequestDispatcher dispatcher) : PlatformAction<SearchErpProductsInput, IReadOnlyList<ErpProductDto>>
{
    public override string Key => "erp.search_products";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpSearchProducts");

    public override string Description => L("hints.erpSearchProducts");

    public override string RequiredFeature => ErpFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<ErpProductDto>> ExecuteAsync(SearchErpProductsInput input, ActionContext context, CancellationToken cancellationToken)
        => (await dispatcher.SendAsync(
            new ListErpProductsQuery(input.Query, input.Category, input.LowStockOnly, false, 1, Math.Clamp(input.Limit, 1, 100)),
            cancellationToken).ConfigureAwait(false)).Items;
}

public sealed class GetErpProductStockInput
{
    [Explained("params.sku")]
    public string? Sku { get; init; }

    [Explained("params.productId")]
    public Guid? ProductId { get; init; }
}

internal sealed class GetErpProductStockAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<GetErpProductStockInput, ErpProductDetailDto>
{
    public override string Key => "erp.get_product_stock";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpGetProduct");

    public override string Description => L("hints.erpGetProduct");

    public override string RequiredFeature => ErpFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<ErpProductDetailDto> ExecuteAsync(GetErpProductStockInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(
            new GetErpProductQuery(await refs.ProductAsync(input.ProductId, input.Sku, "sku", cancellationToken).ConfigureAwait(false)),
            cancellationToken).ConfigureAwait(false);
}

public sealed class GetErpSummaryInput;

internal sealed class GetErpSummaryAction(IRequestDispatcher dispatcher) : PlatformAction<GetErpSummaryInput, ErpSummaryDto>
{
    public override string Key => "erp.get_summary";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpOverview");

    public override string Description => L("hints.erpOverview");

    public override string RequiredFeature => ErpFeatures.View;

    public override bool IsMutation => false;

    protected override Task<ErpSummaryDto> ExecuteAsync(GetErpSummaryInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new GetErpSummaryQuery(), cancellationToken);
}

public sealed class ErpOrderLineInput
{
    [Explained("params.sku")]
    public string? Sku { get; init; }

    [Explained("params.productId")]
    public Guid? ProductId { get; init; }

    [Explained("params.lineQuantity")]
    public required decimal Quantity { get; init; }

    [Explained("params.unitPrice")]
    public decimal? UnitPrice { get; init; }
}

public sealed class ListErpSalesOrdersInput
{
    [Explained("params.saleStatus")]
    public ErpSalesOrderStatus? Status { get; init; }

    [Explained("params.openSales")]
    public bool Pending { get; init; }

    [Explained("params.salesOfCompany")]
    public Guid? CompanyId { get; init; }

    [Explained("params.salesOfDeal")]
    public Guid? DealId { get; init; }

    [Explained("params.saleSearch")]
    public string? Search { get; init; }

    [Explained("params.limit20")]
    public int Limit { get; init; } = 20;
}

internal sealed class ListErpSalesOrdersAction(IRequestDispatcher dispatcher) : PlatformAction<ListErpSalesOrdersInput, IReadOnlyList<ErpSalesOrderDto>>
{
    public override string Key => "erp.list_sales_orders";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpListSales");

    public override string Description => L("hints.erpListSales");

    public override string RequiredFeature => ErpFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<ErpSalesOrderDto>> ExecuteAsync(ListErpSalesOrdersInput input, ActionContext context, CancellationToken cancellationToken)
        => (await dispatcher.SendAsync(
            new ListErpSalesOrdersQuery(input.Search, input.Status, input.CompanyId, input.DealId, null, 1, Math.Clamp(input.Limit, 1, 100), input.Pending),
            cancellationToken).ConfigureAwait(false)).Items;
}

public sealed class ErpOrderRefInput
{
    [Explained("params.orderNumber")]
    public required string Order { get; init; }
}

internal sealed class GetErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpOrderRefInput, ErpSalesOrderDto>
{
    public override string Key => "erp.get_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpGetSale");

    public override string Description => L("hints.erpGetSale");

    public override string RequiredFeature => ErpFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(ErpOrderRefInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(new GetErpSalesOrderQuery(await refs.SalesOrderAsync(input.Order, cancellationToken).ConfigureAwait(false)), cancellationToken)
            .ConfigureAwait(false);
}

public sealed class CreateErpSalesOrderInput
{
    [Explained("params.saleDeal")]
    public Guid? DealId { get; init; }

    [Explained("params.saleCompany")]
    public Guid? CompanyId { get; init; }

    [Explained("params.contactId")]
    public Guid? ContactId { get; init; }

    [Explained("params.shipWarehouse")]
    public string? Warehouse { get; init; }

    [Explained("params.saleCurrency")]
    public string? Currency { get; init; }

    [Explained("params.saleNote")]
    public string Note { get; init; } = string.Empty;

    [Explained("params.lines")]
    public required List<ErpOrderLineInput> Lines { get; init; }

    [Explained("params.confirmNow")]
    public bool Confirm { get; init; }
}

internal sealed class CreateErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<CreateErpSalesOrderInput, ErpSalesOrderDto>
{
    public override string Key => "erp.create_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpCreateSale");

    public override string Description => L("hints.erpCreateSale");

    public override string RequiredFeature => ErpFeatures.Sales;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(CreateErpSalesOrderInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(new CreateErpSalesOrderCommand(new SaveErpSalesOrderRequest
        {
            DealId = input.DealId,
            CompanyId = input.CompanyId,
            ContactId = input.ContactId,
            WarehouseId = await refs.WarehouseAsync(input.Warehouse, cancellationToken).ConfigureAwait(false),
            Currency = input.Currency,
            Note = input.Note,
            Lines = await refs.LinesAsync(input.Lines, cancellationToken).ConfigureAwait(false),
        }, input.Confirm), cancellationToken).ConfigureAwait(false);
}

internal sealed class ConfirmErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpOrderRefInput, ErpSalesOrderDto>
{
    public override string Key => "erp.confirm_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpConfirmSale");

    public override string Description => L("hints.erpConfirmSale");

    public override string RequiredFeature => ErpFeatures.Sales;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(ErpOrderRefInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.SalesOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new ConfirmErpSalesOrderCommand(orderId), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class ErpQuantityLineInput
{
    [Explained("params.sku")]
    public string? Sku { get; init; }

    [Explained("params.productId")]
    public Guid? ProductId { get; init; }

    [Explained("params.lineQuantity")]
    public required decimal Quantity { get; init; }
}

public sealed class ErpDeliveryInput
{
    [Explained("params.orderNumber")]
    public required string Order { get; init; }

    [Explained("params.partLines")]
    public IReadOnlyList<ErpQuantityLineInput>? Lines { get; init; }

    [Explained("params.shipNote")]
    public string? Note { get; init; }
}

public sealed class ErpReturnInput
{
    [Explained("params.orderNumber")]
    public required string Order { get; init; }

    [Explained("params.returnLines")]
    public required IReadOnlyList<ErpQuantityLineInput> Lines { get; init; }

    [Explained("params.orderWarehouse")]
    public string? Warehouse { get; init; }

    [Explained("params.returnReason")]
    public required string Note { get; init; }
}

internal sealed class ShipErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpDeliveryInput, ErpSalesOrderDto>
{
    public override string Key => "erp.ship_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpShipSale");

    public override string Description => L("hints.erpShipSale");

    public override string RequiredFeature => ErpFeatures.Sales;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(ErpDeliveryInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.SalesOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        var request = await refs.DeliveryAsync(input, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new ShipErpSalesOrderCommand(orderId, request, context.RunId), cancellationToken).ConfigureAwait(false);
    }
}

internal sealed class CloseErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpOrderRefInput, ErpSalesOrderDto>
{
    public override string Key => "erp.close_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpFinishShipping");

    public override string Description => L("hints.erpFinishShipping");

    public override string RequiredFeature => ErpFeatures.Sales;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(ErpOrderRefInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.SalesOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new CloseErpSalesOrderCommand(orderId), cancellationToken).ConfigureAwait(false);
    }
}

internal sealed class ReturnErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpReturnInput, ErpSalesOrderDto>
{
    public override string Key => "erp.return_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpCustomerReturn");

    public override string Description => L("hints.erpCustomerReturn");

    public override string RequiredFeature => ErpFeatures.Sales;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(ErpReturnInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.SalesOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        var request = await refs.ReturnAsync(input, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new ReturnErpSalesOrderCommand(orderId, request, context.RunId), cancellationToken).ConfigureAwait(false);
    }
}

internal sealed class CancelErpSalesOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpOrderRefInput, ErpSalesOrderDto>
{
    public override string Key => "erp.cancel_sales_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpCancelSale");

    public override string Description => L("hints.erpCancelSale");

    public override string RequiredFeature => ErpFeatures.Sales;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpSalesOrderDto> ExecuteAsync(ErpOrderRefInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.SalesOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new CancelErpSalesOrderCommand(orderId), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class ListErpPurchaseOrdersInput
{
    [Explained("params.purchaseStatus")]
    public ErpPurchaseOrderStatus? Status { get; init; }

    [Explained("params.openPurchases")]
    public bool Pending { get; init; }

    [Explained("params.purchasesOfSupplier")]
    public Guid? SupplierId { get; init; }

    [Explained("params.purchaseSearch")]
    public string? Search { get; init; }

    [Explained("params.limit20")]
    public int Limit { get; init; } = 20;
}

internal sealed class ListErpPurchaseOrdersAction(IRequestDispatcher dispatcher) : PlatformAction<ListErpPurchaseOrdersInput, IReadOnlyList<ErpPurchaseOrderDto>>
{
    public override string Key => "erp.list_purchase_orders";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpListPurchases");

    public override string Description => L("hints.erpListPurchases");

    public override string RequiredFeature => ErpFeatures.View;

    public override bool IsMutation => false;

    protected override async Task<IReadOnlyList<ErpPurchaseOrderDto>> ExecuteAsync(ListErpPurchaseOrdersInput input, ActionContext context, CancellationToken cancellationToken)
        => (await dispatcher.SendAsync(
            new ListErpPurchaseOrdersQuery(input.Search, input.Status, input.SupplierId, 1, Math.Clamp(input.Limit, 1, 100), input.Pending),
            cancellationToken).ConfigureAwait(false)).Items;
}

public sealed class CreateErpPurchaseOrderInput
{
    [Explained("params.supplierId")]
    public required Guid SupplierId { get; init; }

    [Explained("params.receiveWarehouse")]
    public string? Warehouse { get; init; }

    [Explained("params.dealCurrency")]
    public string? Currency { get; init; }

    [Explained("params.expectedDate")]
    public DateOnly? ExpectedDate { get; init; }

    [Explained("fields.note")]
    public string Note { get; init; } = string.Empty;

    [Explained("params.lines")]
    public required List<ErpOrderLineInput> Lines { get; init; }
}

internal sealed class CreateErpPurchaseOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<CreateErpPurchaseOrderInput, ErpPurchaseOrderDto>
{
    public override string Key => "erp.create_purchase_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpDraftPurchase");

    public override string Description => L("hints.erpDraftPurchase");

    public override string RequiredFeature => ErpFeatures.Purchase;

    protected override async Task<ErpPurchaseOrderDto> ExecuteAsync(CreateErpPurchaseOrderInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(new CreateErpPurchaseOrderCommand(new SaveErpPurchaseOrderRequest
        {
            SupplierId = input.SupplierId,
            WarehouseId = await refs.WarehouseAsync(input.Warehouse, cancellationToken).ConfigureAwait(false),
            Currency = input.Currency,
            ExpectedDate = input.ExpectedDate,
            Note = input.Note,
            Lines = await refs.LinesAsync(input.Lines, cancellationToken).ConfigureAwait(false),
        }), cancellationToken).ConfigureAwait(false);
}

internal sealed class PlaceErpPurchaseOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpOrderRefInput, ErpPurchaseOrderDto>
{
    public override string Key => "erp.place_purchase_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpPlacePurchase");

    public override string Description => L("hints.erpPlacePurchase");

    public override string RequiredFeature => ErpFeatures.Purchase;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpPurchaseOrderDto> ExecuteAsync(ErpOrderRefInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.PurchaseOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new PlaceErpPurchaseOrderCommand(orderId), cancellationToken).ConfigureAwait(false);
    }
}

internal sealed class ReceiveErpPurchaseOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpDeliveryInput, ErpPurchaseOrderDto>
{
    public override string Key => "erp.receive_purchase_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpReceivePurchase");

    public override string Description => L("hints.erpReceivePurchase");

    public override string RequiredFeature => ErpFeatures.Purchase;

    protected override async Task<ErpPurchaseOrderDto> ExecuteAsync(ErpDeliveryInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.PurchaseOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        var request = await refs.DeliveryAsync(input, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new ReceiveErpPurchaseOrderCommand(orderId, request, context.RunId), cancellationToken).ConfigureAwait(false);
    }
}

internal sealed class CloseErpPurchaseOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpOrderRefInput, ErpPurchaseOrderDto>
{
    public override string Key => "erp.close_purchase_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpFinishReceiving");

    public override string Description => L("hints.erpFinishReceiving");

    public override string RequiredFeature => ErpFeatures.Purchase;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpPurchaseOrderDto> ExecuteAsync(ErpOrderRefInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.PurchaseOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new CloseErpPurchaseOrderCommand(orderId), cancellationToken).ConfigureAwait(false);
    }
}

internal sealed class ReturnErpPurchaseOrderAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<ErpReturnInput, ErpPurchaseOrderDto>
{
    public override string Key => "erp.return_purchase_order";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpSupplierReturn");

    public override string Description => L("hints.erpSupplierReturn");

    public override string RequiredFeature => ErpFeatures.Purchase;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpPurchaseOrderDto> ExecuteAsync(ErpReturnInput input, ActionContext context, CancellationToken cancellationToken)
    {
        var orderId = await refs.PurchaseOrderAsync(input.Order, cancellationToken).ConfigureAwait(false);
        var request = await refs.ReturnAsync(input, cancellationToken).ConfigureAwait(false);
        return await dispatcher.SendAsync(new ReturnErpPurchaseOrderCommand(orderId, request, context.RunId), cancellationToken).ConfigureAwait(false);
    }
}

public sealed class AdjustErpStockInput
{
    [Explained("params.sku")]
    public string? Sku { get; init; }

    [Explained("params.productId")]
    public Guid? ProductId { get; init; }

    [Explained("params.warehouse")]
    public string? Warehouse { get; init; }

    [Explained("params.stockChange")]
    public decimal? Quantity { get; init; }

    [Explained("params.stockCounted")]
    public decimal? CountedQuantity { get; init; }

    [Explained("params.stockUnitCost")]
    public decimal? UnitCost { get; init; }

    [Explained("params.adjustReason")]
    public required string Note { get; init; }
}

internal sealed class AdjustErpStockAction(IRequestDispatcher dispatcher, ErpRefs refs) : PlatformAction<AdjustErpStockInput, ErpStockLevelDto>
{
    public override string Key => "erp.adjust_stock";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpAdjustStock");

    public override string Description => L("hints.erpAdjustStock");

    public override string RequiredFeature => ErpFeatures.Inventory;

    public override ApprovalPolicy ApprovalPolicy => ApprovalPolicy.RequiredForAgents;

    protected override async Task<ErpStockLevelDto> ExecuteAsync(AdjustErpStockInput input, ActionContext context, CancellationToken cancellationToken)
        => await dispatcher.SendAsync(new AdjustErpStockCommand(new AdjustErpStockRequest
        {
            ProductId = await refs.ProductAsync(input.ProductId, input.Sku, "sku", cancellationToken).ConfigureAwait(false),
            WarehouseId = await refs.WarehouseAsync(input.Warehouse, cancellationToken).ConfigureAwait(false),
            Quantity = input.Quantity,
            CountedQuantity = input.CountedQuantity,
            UnitCost = input.UnitCost,
            Note = input.Note,
        }, context.RunId), cancellationToken).ConfigureAwait(false);
}

public sealed class CreateErpProductInput
{
    [Explained("params.newSku")]
    public required string Sku { get; init; }

    [Explained("params.productName")]
    public required string Name { get; init; }

    [Explained("params.productUnit")]
    public string Unit { get; init; } = L("erp.piece");

    [Explained("params.category")]
    public string Category { get; init; } = string.Empty;

    [Explained("params.productDescription")]
    public string Description { get; init; } = string.Empty;

    [Explained("params.salesPrice")]
    public decimal? Price { get; init; }

    [Explained("params.purchasePrice")]
    public decimal? Cost { get; init; }

    [Explained("params.priceCurrency")]
    public string? Currency { get; init; }

    [Explained("params.tracked")]
    public bool TrackInventory { get; init; } = true;

    [Explained("params.reorderPoint")]
    public decimal? ReorderPoint { get; init; }
}

internal sealed class CreateErpProductAction(IRequestDispatcher dispatcher) : PlatformAction<CreateErpProductInput, ErpProductDto>
{
    public override string Key => "erp.create_product";

    public override string ModuleKey => ErpModule.ModuleKey;

    public override string Title => L("titles.erpCreateProduct");

    public override string Description => L("hints.erpCreateProduct");

    public override string RequiredFeature => ErpFeatures.Inventory;

    protected override Task<ErpProductDto> ExecuteAsync(CreateErpProductInput input, ActionContext context, CancellationToken cancellationToken)
        => dispatcher.SendAsync(new CreateErpProductCommand(new SaveErpProductRequest
        {
            Sku = input.Sku,
            Name = input.Name,
            Unit = input.Unit,
            Category = input.Category,
            Description = input.Description,
            Price = input.Price,
            Cost = input.Cost,
            Currency = input.Currency,
            TrackInventory = input.TrackInventory,
            ReorderPoint = input.ReorderPoint,
        }), cancellationToken);
}

/// <summary>
/// 动作里用编码、名称、订单号指代记录，这里统一解析成 ID，找不到时给出模型能据此改正的提示。
/// 直接在当前空间里查，不经过需要查看权限的查询：动作入口已按动作声明的权限检查过，
/// 例如只有库存权限的成员用编码调整库存，和用产品 ID 一样能执行。
/// </summary>
internal sealed class ErpRefs(IAppDbContext db)
{
    public async Task<Guid> ProductAsync(Guid? productId, string? sku, string field, CancellationToken cancellationToken)
    {
        if (productId is { } id)
        {
            return id;
        }

        if (string.IsNullOrWhiteSpace(sku))
        {
            throw Invalid(field, L("erp.productMissing"));
        }

        var normalized = ErpProductHandlers.NormalizeSku(sku);
        return await db.ErpProducts.AsNoTracking().Where(p => p.Sku == normalized).Select(p => (Guid?)p.Id)
                   .FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false)
               ?? throw Invalid(field, L("erp.skuNotFound", ("sku", sku.Trim())));
    }

    public async Task<IReadOnlyList<ErpOrderLineRequest>> LinesAsync(IReadOnlyList<ErpOrderLineInput> lines, CancellationToken cancellationToken)
    {
        var result = new List<ErpOrderLineRequest>(lines.Count);
        foreach (var line in lines)
        {
            result.Add(new ErpOrderLineRequest
            {
                ProductId = await ProductAsync(line.ProductId, line.Sku, "lines", cancellationToken).ConfigureAwait(false),
                Quantity = line.Quantity,
                UnitPrice = line.UnitPrice,
            });
        }

        return result;
    }

    public async Task<ErpDeliveryRequest> DeliveryAsync(ErpDeliveryInput input, CancellationToken cancellationToken)
        => new()
        {
            Lines = input.Lines is { Count: > 0 } lines ? await QuantityLinesAsync(lines, cancellationToken).ConfigureAwait(false) : null,
            Note = input.Note ?? string.Empty,
        };

    public async Task<ErpReturnRequest> ReturnAsync(ErpReturnInput input, CancellationToken cancellationToken)
        => new()
        {
            Lines = await QuantityLinesAsync(input.Lines, cancellationToken).ConfigureAwait(false),
            WarehouseId = await WarehouseAsync(input.Warehouse, cancellationToken).ConfigureAwait(false),
            Note = input.Note,
        };

    private async Task<IReadOnlyList<ErpQuantityLineRequest>> QuantityLinesAsync(IReadOnlyList<ErpQuantityLineInput> lines, CancellationToken cancellationToken)
    {
        var result = new List<ErpQuantityLineRequest>(lines.Count);
        foreach (var line in lines)
        {
            result.Add(new ErpQuantityLineRequest
            {
                ProductId = await ProductAsync(line.ProductId, line.Sku, "lines", cancellationToken).ConfigureAwait(false),
                Quantity = line.Quantity,
            });
        }

        return result;
    }

    public async Task<Guid?> WarehouseAsync(string? name, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            return null;
        }

        var warehouses = await db.ErpWarehouses.AsNoTracking().OrderByDescending(w => w.IsDefault).ThenBy(w => w.CreatedAt)
            .Select(w => new { w.Id, w.Name }).ToListAsync(cancellationToken).ConfigureAwait(false);
        var wanted = name.Trim();
        return warehouses.FirstOrDefault(w => string.Equals(w.Name, wanted, StringComparison.OrdinalIgnoreCase))?.Id
               ?? throw Invalid("warehouse", L("erp.noWarehouse", ("name", wanted), ("warehouses", Listed(warehouses.Select(w => w.Name)))));
    }

    /// <summary>
    /// 订单号（例如 SO-0001，不区分大小写）或订单 ID。
    /// </summary>
    public async Task<Guid> SalesOrderAsync(string reference, CancellationToken cancellationToken)
    {
        if (Guid.TryParse(reference, out var id))
        {
            return id;
        }

        var number = reference.Trim().ToUpperInvariant();
        return await db.ErpSalesOrders.AsNoTracking().Where(o => o.Number == number).Select(o => (Guid?)o.Id)
                   .FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false)
               ?? throw new NotFoundException("erp_sales_order", number);
    }

    /// <summary>
    /// 订单号（例如 PO-0001，不区分大小写）或订单 ID。
    /// </summary>
    public async Task<Guid> PurchaseOrderAsync(string reference, CancellationToken cancellationToken)
    {
        if (Guid.TryParse(reference, out var id))
        {
            return id;
        }

        var number = reference.Trim().ToUpperInvariant();
        return await db.ErpPurchaseOrders.AsNoTracking().Where(o => o.Number == number).Select(o => (Guid?)o.Id)
                   .FirstOrDefaultAsync(cancellationToken).ConfigureAwait(false)
               ?? throw new NotFoundException("erp_purchase_order", number);
    }

    private static ValidationFailedException Invalid(string field, string message) => new(new Dictionary<string, string[]> { [field] = [message] });
}
