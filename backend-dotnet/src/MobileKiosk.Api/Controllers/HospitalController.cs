using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using MobileKiosk.Api.Hospitals;

namespace MobileKiosk.Api.Controllers;

[ApiController]
[Route("api/hospitals")]
public sealed class HospitalController(
    HospitalRegistryService registry,
    HospitalSettingsService settingsService) : ControllerBase
{
    [HttpGet("{ykiho}")]
    public IActionResult GetHospital(string ykiho)
    {
        var hospital = registry.FindPublic(ykiho);
        if (hospital is null)
            return NotFound(new { success = false, message = "등록되지 않은 요양기관번호입니다." });

        return Ok(new { success = true, data = hospital });
    }

    [HttpGet("{ykiho}/settings")]
    public IActionResult GetHospitalSettings(string ykiho)
    {
        var hospital = registry.FindPublic(ykiho);
        if (hospital is null)
            return NotFound(new { success = false, message = "등록되지 않은 요양기관번호입니다." });

        var settings = settingsService.GetSettings(hospital);
        return Ok(new { success = true, data = settings });
    }

    [HttpPut("{ykiho}/settings")]
    public IActionResult UpdateHospitalSettings(
        string ykiho,
        [FromBody] UpdateHospitalSettingsRequest? request)
    {
        var config = registry.FindConfig(ykiho);
        if (config is null)
            return NotFound(new { success = false, message = "등록되지 않은 요양기관번호입니다." });

        if (!string.IsNullOrWhiteSpace(config.AdminPin))
        {
            var providedPin = Request.Headers["X-Admin-Pin"].ToString().Trim();
            if (!FixedTimeEquals(providedPin, config.AdminPin.Trim()))
            {
                return Unauthorized(new
                {
                    success = false,
                    code = "INVALID_ADMIN_PIN",
                    message = "관리자 비밀번호가 올바르지 않습니다."
                });
            }
        }

        var publicInfo = new PublicHospitalInfo(config.Ykiho, config.Name, config.Enabled);
        if (!settingsService.TryUpdateSettings(publicInfo, request, out var updated, out var errorMessage))
            return BadRequest(new { success = false, message = errorMessage });

        return Ok(new { success = true, data = updated });
    }

    private static bool FixedTimeEquals(string left, string right)
    {
        if (string.IsNullOrEmpty(left) || string.IsNullOrEmpty(right))
            return false;

        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(left),
            Encoding.UTF8.GetBytes(right));
    }
}
