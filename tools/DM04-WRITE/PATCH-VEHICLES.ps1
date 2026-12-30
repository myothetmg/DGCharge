param([Parameter(Mandatory=$true)][string]$Source)
$ErrorActionPreference='Stop'
function Replace-One([string]$s,[string]$old,[string]$new){if([regex]::Matches($s,[regex]::Escape($old)).Count -ne 1){throw "Vehicle source drift: $old"};return $s.Replace($old,$new)}
if($Source -notmatch '\bDelete\b'){throw 'Delete decorator missing'}
$Source=Replace-One $Source 'if(mine&&v.owner_driver_id!==await this.own(c,u))throw new ForbiddenException();' 'if(mine){if(u.account_type!=="driver"||u.roles.length!==1||u.roles[0]!=="individual_driver"||v.owner_type!=="individual_driver"||v.owner_driver_id!==await this.own(c,u))throw new ForbiddenException();await this.busy(c,id);}'
$Source=Replace-One $Source 'private async busy(c:any,id:string)' @'
async removeOwn(u:any,id:string){if(u.account_type!=='driver'||u.roles.length!==1||u.roles[0]!=='individual_driver')throw new ForbiddenException();return this.db.transaction(async c=>{const owner=await this.own(c,u);const v=(await c.query("SELECT * FROM vehicles WHERE id=$1 AND owner_type='individual_driver' AND owner_driver_id=$2 AND deleted_at IS NULL FOR UPDATE",[id,owner])).rows[0];if(!v)throw new NotFoundException();await this.busy(c,id);const a=(await c.query('UPDATE vehicles SET deleted_at=now(),updated_at=now(),updated_by=$2 WHERE id=$1 RETURNING *',[id,u.id])).rows[0];await this.audit(c,u,'vehicles.remove',id,v,a);return {removed:true};});}
 private async busy(c:any,id:string)
'@
$Source=Replace-One $Source "'starting','preparing','charging','suspended','finishing'" "'starting','preparing','charging','suspended','finishing','stopping'"
$Source=Replace-One $Source "@Post('drivers/me/vehicles') @RequirePermissions('vehicle.create') ownCreate(@Req() r:any,@Body() b:any){return this.s.create(r.identity,b);}" "@Post('drivers/me/vehicles') @RequirePermissions('vehicle.create') ownCreate(@Req() r:any,@Body() b:any){if(r.identity.account_type!=='driver'||r.identity.roles.length!==1||r.identity.roles[0]!=='individual_driver')throw new ForbiddenException();return this.s.create(r.identity,b);}"
$Source=Replace-One $Source "@Get('drivers/me/vehicles')" "@Delete('drivers/me/vehicles/:id') @RequirePermissions('vehicle.update') ownRemove(@Req() r:any,@Param('id',ParseUUIDPipe) id:string){return this.s.removeOwn(r.identity,id);}`n @Get('drivers/me/vehicles')"
return $Source
