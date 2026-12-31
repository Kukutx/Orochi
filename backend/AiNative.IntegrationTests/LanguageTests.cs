using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using AiNative.Application.Common;
using AiNative.Contracts.Auth;
using AiNative.Contracts.Chat;
using AiNative.Contracts.Common;
using AiNative.Contracts.Crm;
using AiNative.Contracts.Erp;
using AiNative.Contracts.Platform;
using AiNative.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.AI;

namespace AiNative.IntegrationTests;

public sealed class LanguageTests(PostgresFixture postgres) : IntegrationTest(postgres)
{
    [Fact]
    public async Task A_member_reads_their_own_language_and_otherwise_that_of_the_space()
    {
        using var client = Client((await RegisterAsync()).AccessToken);
        var session = await GetAsync<SessionDto>(client, "/api/auth/session");
        (session.User.Language, session.Tenant.Language, session.Language).Should().Be((null, "zh-CN", "zh-CN"));
        (await ErrorAsync(client)).Should().EndWith("不存在。");

        // 空间换成英语：没有自己选语言的成员从下一个请求起就是英语。
        (await SpaceAsync(client, "EN")).Language.Should().Be("en");
        (await ErrorAsync(client)).Should().EndWith("does not exist.");

        // 自己选意大利语：只影响自己，空间不变。
        session = await PutAsync<SessionDto>(client, "/api/auth/language", new SetLanguageRequest { Language = "it" });
        (session.User.Language, session.Tenant.Language, session.Language).Should().Be(("it", "en", "it"));
        (await ErrorAsync(client)).Should().EndWith("non esiste.");
        client.DefaultRequestHeaders.AcceptLanguage.ParseAdd("zh-CN");
        (await ErrorAsync(client)).Should().EndWith("non esiste.", "a signed-in member has their own language, whatever the browser asks for");

        // 改回跟随空间。
        session = await PutAsync<SessionDto>(client, "/api/auth/language", new SetLanguageRequest());
        (session.User.Language, session.Language).Should().Be((null, "en"));
        (await ErrorAsync(client)).Should().EndWith("does not exist.");
    }

    [Fact]
    public async Task Before_signing_in_the_browser_decides()
    {
        await RegisterAsync();
        (await SignInErrorAsync("fr-FR, it-IT;q=0.8, en;q=0.5")).Should().Be("Email o password non corretta.");
        (await SignInErrorAsync("en;q=0.2, zh-TW")).Should().Be("邮箱或密码不正确。");
        (await SignInErrorAsync(null)).Should().Be("邮箱或密码不正确。", "the language of the deployment");
        (await SignInErrorAsync("fr")).Should().Be("邮箱或密码不正确。", "the language of the deployment");
    }

    [Fact]
    public async Task A_new_space_speaks_the_language_of_the_deployment_and_its_owner_that_of_the_page_they_signed_up_on()
    {
        await using var app = Factory.WithWebHostBuilder(builder => builder.UseSetting("Auth:DefaultLanguage", "it"));
        using var anonymous = app.CreateClient();
        var token = string.Empty;
        async Task<SessionDto> SignUpAsync(string email, string? language)
        {
            var response = await anonymous.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = "Passw0rd!x", DisplayName = "Io", TenantName = "Officina", Language = language }, PlatformJson.Options, Ct);
            response.EnsureSuccessStatusCode();
            var auth = (await response.Content.ReadFromJsonAsync<AuthResponse>(PlatformJson.Options, Ct))!;
            token = auth.AccessToken;
            return auth.Session;
        }

        var english = await SignUpAsync("en@example.com", "en");
        (english.Tenant.Language, english.User.Language, english.Language).Should().Be(("it", "en", "en"));
        using (var client = app.CreateClient())
        {
            client.DefaultRequestHeaders.Authorization = new("Bearer", token);
            (await GetAsync<List<RoleDto>>(client, "/api/roles")).Single(r => r.Key == "admin").Name.Should().Be("Amministratore", "what a workspace starts with is in its own language");
            (await GetAsync<CrmPipelineDto>(client, "/api/crm/deals/pipeline")).Stages.Select(s => s.Stage.Name).Should().Contain("Offerta");
            (await StarterAgentAsync(client)).Title.Should().Be("Assistente principale");
        }

        var italian = await SignUpAsync("it@example.com", "it");
        (italian.Tenant.Language, italian.User.Language, italian.Language).Should().Be(("it", null, "it"));
        var unknown = await SignUpAsync("fr@example.com", "fr");
        (unknown.User.Language, unknown.Language).Should().Be((null, "it"));

        await using var broken = Factory.WithWebHostBuilder(builder => builder.UseSetting("Auth:DefaultLanguage", "italian"));
        broken.Invoking(b => b.CreateClient()).Should().Throw<Exception>("a wrong language is reported at startup, not when somebody signs up");
    }

    [Fact]
    public async Task An_unknown_language_is_refused_and_an_older_client_does_not_reset_the_one_of_the_space()
    {
        using var client = Client((await RegisterAsync()).AccessToken);
        (await client.PutAsJsonAsync("/api/auth/language", new SetLanguageRequest { Language = "klingon" }, PlatformJson.Options, Ct)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var settings = new UpdateTenantSettingsRequest { Name = "甲", TimeZone = "UTC", Language = "klingon" };
        (await client.PutAsJsonAsync("/api/tenant/settings", settings, PlatformJson.Options, Ct)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        await SpaceAsync(client, "it");
        (await PutAsync<TenantSettingsDto>(client, "/api/tenant/settings", new { name = "乙", timeZone = "UTC" })).Language.Should().Be("it");
    }

    [Fact]
    public async Task What_is_stored_for_everybody_is_in_the_language_of_the_space_whoever_clicked()
    {
        using var client = Client((await RegisterAsync()).AccessToken);
        await PutAsync<SessionDto>(client, "/api/auth/language", new SetLanguageRequest { Language = "it" });

        var product = await PostAsync<ErpProductDto>(client, "/api/erp/products", new { sku = "W-1", name = "Chiave inglese" });
        product.Unit.Should().Be("件");
        await PostAsync<ErpStockLevelDto>(client, "/api/erp/stock/adjust", new AdjustErpStockRequest { ProductId = product.Id, CountedQuantity = 6 });
        var movements = await GetAsync<PagedResult<ErpStockMovementDto>>(client, $"/api/erp/stock/movements?productId={product.Id}");
        movements.Items.Should().ContainSingle().Which.Note.Should().Be("盘点：0 → 6");
        (await ErrorAsync(client)).Should().EndWith("non esiste.", "the member still reads their own language");
    }

    [Fact]
    public async Task The_model_gets_the_same_tools_whatever_the_member_reads()
    {
        using var client = Client((await RegisterAsync()).AccessToken);
        List<string> requests = [];
        Factory.Script.Handler = (messages, options) =>
        {
            requests.Add(messages[0].Text + string.Concat(options!.Tools!.OfType<AIFunctionDeclaration>().Select(t => $"\n{t.Name}: {t.Description} {t.JsonSchema}")));
            return Task.FromResult(ScriptedModel.Reply("Ok."));
        };
        var conversation = await PostAsync<ConversationDto>(client, "/api/conversations", new CreateConversationRequest());
        foreach (var language in new[] { "zh-CN", "it" })
        {
            await PutAsync<SessionDto>(client, "/api/auth/language", new SetLanguageRequest { Language = language });
            using var response = await client.PostAsJsonAsync($"/api/conversations/{conversation.Id}/messages", new SendMessageRequest { Text = "Ciao" }, PlatformJson.Options, Ct);
            (await response.Content.ReadAsStringAsync(Ct)).Should().Contain("\"done\"");
        }

        requests.Should().HaveCount(2);
        requests[0].Should().Contain("tasks_create");
        requests[1].Should().Be(requests[0], "system prompt and tools head every request; a change loses the prompt cache");
    }

    private static Task<TenantSettingsDto> SpaceAsync(HttpClient client, string language)
        => PutAsync<TenantSettingsDto>(client, "/api/tenant/settings", new UpdateTenantSettingsRequest { Name = "测试空间", TimeZone = "UTC", Language = language });

    private static async Task<string?> ErrorAsync(HttpClient client)
    {
        var response = await client.GetAsync(new Uri($"/api/crm/deals/{Guid.NewGuid()}", UriKind.Relative), Ct);
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("title").GetString();
    }

    private async Task<string?> SignInErrorAsync(string? languages)
    {
        using var client = Client();
        if (languages is not null)
        {
            client.DefaultRequestHeaders.TryAddWithoutValidation("Accept-Language", languages);
        }

        var response = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = "owner@example.com", Password = "wrong" }, PlatformJson.Options, Ct);
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("title").GetString();
    }
}
